import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { bookings, driverProfiles, flights, payments, pools, users, zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Booking detail — visible to the owner, the assigned pool driver, or admin. */
export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");

  const [row] = await db
    .select({ booking: bookings, flight: flights, zone: zones, pool: pools, payment: payments })
    .from(bookings)
    .innerJoin(flights, eq(bookings.flightId, flights.id))
    .innerJoin(zones, eq(bookings.zoneId, zones.id))
    .leftJoin(pools, eq(bookings.poolId, pools.id))
    .leftJoin(payments, eq(payments.bookingId, bookings.id))
    .where(eq(bookings.id, id))
    .limit(1);

  if (!row) return fail(404, "NOT_FOUND", "Booking not found.");

  const isOwner = row.booking.passengerId === user.id;
  const isAdmin = user.role === "admin";
  const isPoolDriver = row.pool?.driverId === user.id;
  if (!isOwner && !isAdmin && !isPoolDriver) {
    return fail(403, "FORBIDDEN", "You do not have access to this booking.");
  }

  let driver: { name: string; phone: string | null; vehicleModel: string; vehiclePlate: string; rating: string } | null = null;
  let members: { id: string; name: string; seats: number; status: string }[] = [];

  if (row.pool) {
    if (row.pool.driverId) {
      const [d] = await db
        .select({ name: users.name, phone: users.phone, vehicleModel: driverProfiles.vehicleModel, vehiclePlate: driverProfiles.vehiclePlate, rating: driverProfiles.rating })
        .from(users)
        .innerJoin(driverProfiles, eq(driverProfiles.userId, users.id))
        .where(eq(users.id, row.pool.driverId))
        .limit(1);
      driver = d ?? null;
    }
    const memberRows = await db
      .select({ id: bookings.id, name: users.name, seats: bookings.seats, status: bookings.status })
      .from(bookings)
      .innerJoin(users, eq(bookings.passengerId, users.id))
      .where(and(eq(bookings.poolId, row.pool.id), ne(bookings.status, "cancelled")));
    members = memberRows;
  }

  return ok({ ...row, driver, members });
}
