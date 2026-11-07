import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, reports } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["sos", "fare_dispute", "delay", "safety", "other"]),
  message: z.string().trim().min(4, "Add a short description so our ops team can act.").max(1000),
  bookingId: z.string().uuid().optional(),
});

/** Passenger/driver safety + dispute reports (SOS lands here too). */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(422, "VALIDATION", first?.message ?? "Please check the report details.");
  }

  if (parsed.data.bookingId) {
    const [booking] = await db.select({ id: bookings.id, passengerId: bookings.passengerId }).from(bookings).where(eq(bookings.id, parsed.data.bookingId)).limit(1);
    if (!booking) return fail(404, "NOT_FOUND", "Booking not found.");
  }

  const [report] = await db
    .insert(reports)
    .values({
      reporterId: user.id,
      bookingId: parsed.data.bookingId ?? null,
      type: parsed.data.type,
      message: parsed.data.message,
    })
    .returning();

  return ok({ report }, { status: 201 });
}
