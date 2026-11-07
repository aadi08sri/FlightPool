import type { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, flights, payments, pools, zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { placeBookingInPool } from "@/lib/matching";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Current passenger's bookings, newest first. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");

  const rows = await db
    .select({ booking: bookings, flight: flights, zone: zones, pool: pools, payment: payments })
    .from(bookings)
    .innerJoin(flights, eq(bookings.flightId, flights.id))
    .innerJoin(zones, eq(bookings.zoneId, zones.id))
    .leftJoin(pools, eq(bookings.poolId, pools.id))
    .leftJoin(payments, eq(payments.bookingId, bookings.id))
    .where(eq(bookings.passengerId, user.id))
    .orderBy(desc(bookings.createdAt));

  return ok({ bookings: rows });
}

const createSchema = z.object({
  flightId: z.string().uuid(),
  zoneId: z.string().uuid(),
  seats: z.number().int().min(1).max(4),
  luggage: z.number().int().min(0).max(6).default(1),
});

/** Create a booking and run deterministic pool matching. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in to book a ride.");
  if (user.role !== "passenger") return fail(403, "PASSENGERS_ONLY", "Only passenger accounts can book rides.");

  const parsed = createSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "VALIDATION", "Please review your ride details.");

  const result = await placeBookingInPool({ passengerId: user.id, ...parsed.data });
  if (!result.ok) return fail(422, result.code, result.message);

  return ok(
    {
      booking: result.booking,
      pool: result.pool,
      memberCount: result.memberCount,
      matched: result.matched,
    },
    { status: 201 },
  );
}
