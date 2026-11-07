import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, flights, pools, zones, type Booking, type PoolRow } from "@/db/schema";
import { bookingReference, poolCode } from "@/lib/ids";
import {
  applyDiscount,
  discountBpsForMembers,
  pickupWindowFor,
  quoteForZone,
} from "@/lib/pricing";

/**
 * Deterministic pool matching.
 *
 * A pool is keyed by (flight, zone). Every booked seat targets exactly one
 * flight, and every rider in a pool lands at or departs toward the same zone,
 * so the matcher never needs fuzzy search: it looks for the earliest-open
 * pool with remaining capacity and joins it, otherwise it forms a new pool
 * with a pickup window derived from the flight schedule and zone distance.
 */

export const POOL_SEAT_CAPACITY = 4;

export interface PlaceBookingInput {
  passengerId: string;
  flightId: string;
  zoneId: string;
  seats: number;
  luggage: number;
}

export type PlaceBookingResult =
  | { ok: true; booking: Booking; pool: PoolRow; memberCount: number; matched: boolean }
  | { ok: false; code: string; message: string };

async function activeMembers(tx: Pick<typeof db, "select">, poolId: string) {
  return tx
    .select()
    .from(bookings)
    .where(and(eq(bookings.poolId, poolId), ne(bookings.status, "cancelled")));
}

/** Re-price every active booking in a pool from the current member count. */
async function repricePool(tx: Pick<typeof db, "update" | "select">, poolId: string): Promise<number> {
  const members = await activeMembers(tx, poolId);
  const bps = discountBpsForMembers(members.length);
  for (const member of members) {
    const { discountInr, finalInr } = applyDiscount(member.baseAmountInr, bps);
    await tx
      .update(bookings)
      .set({ discountBps: bps, discountInr, finalAmountInr: finalInr })
      .where(eq(bookings.id, member.id));
  }
  return members.length;
}

export async function placeBookingInPool(input: PlaceBookingInput): Promise<PlaceBookingResult> {
  const [flight] = await db.select().from(flights).where(eq(flights.id, input.flightId)).limit(1);
  if (!flight) return { ok: false, code: "FLIGHT_NOT_FOUND", message: "We could not verify that flight." };

  const [zone] = await db.select().from(zones).where(eq(zones.id, input.zoneId)).limit(1);
  if (!zone || !zone.active) return { ok: false, code: "ZONE_UNAVAILABLE", message: "That zone is not serviceable right now." };

  if (input.seats < 1 || input.seats > POOL_SEAT_CAPACITY) {
    return { ok: false, code: "INVALID_SEATS", message: "Seats must be between 1 and 4." };
  }

  const direction = flight.direction === "arrival" ? ("from_airport" as const) : ("to_airport" as const);
  const quote = quoteForZone(zone, input.seats);

  return db.transaction(async (tx) => {
    // Earliest open pool on the same flight + zone with room for these seats.
    const candidates = await tx
      .select({
        pool: pools,
        usedSeats: sql<number>`coalesce(sum(case when ${bookings.status} <> 'cancelled' then ${bookings.seats} else 0 end), 0)::int`,
      })
      .from(pools)
      .leftJoin(bookings, eq(bookings.poolId, pools.id))
      .where(and(eq(pools.flightId, flight.id), eq(pools.zoneId, zone.id), eq(pools.status, "forming")))
      .groupBy(pools.id)
      .orderBy(asc(pools.createdAt));

    let pool = candidates.find((c) => c.usedSeats + input.seats <= c.pool.capacity)?.pool ?? null;
    let matched = Boolean(pool);

    if (!pool) {
      const window = pickupWindowFor({
        direction,
        flightDepartsAt: flight.departsAt,
        flightArrivesAt: flight.arrivesAt,
        distanceKm: quote.distanceKm,
      });
      // Pool codes are deterministic; suffix only on a genuine collision.
      let created: PoolRow | undefined;
      for (let suffix = 0; suffix < 5 && !created; suffix++) {
        const code = poolCode(flight.flightNumber, zone.code, suffix);
        const conflict = await tx.select({ id: pools.id }).from(pools).where(eq(pools.code, code)).limit(1);
        if (conflict.length > 0) continue;
        const [row] = await tx
          .insert(pools)
          .values({
            code,
            direction,
            flightId: flight.id,
            zoneId: zone.id,
            status: "forming",
            capacity: POOL_SEAT_CAPACITY,
            pickupWindowStart: window.start,
            pickupWindowEnd: window.end,
          })
          .returning();
        created = row;
      }
      if (!created) return { ok: false as const, code: "POOL_CODE_COLLISION", message: "Could not allocate a pool. Please retry." };
      pool = created;
    }

    const [booking] = await tx
      .insert(bookings)
      .values({
        reference: bookingReference(),
        passengerId: input.passengerId,
        flightId: flight.id,
        zoneId: zone.id,
        poolId: pool.id,
        direction,
        seats: input.seats,
        luggage: input.luggage,
        status: "pooling",
        baseAmountInr: quote.baseAmountInr,
        discountBps: 0,
        discountInr: 0,
        finalAmountInr: quote.baseAmountInr,
      })
      .returning();

    const memberCount = await repricePool(tx, pool.id);
    const [fresh] = await tx.select().from(bookings).where(eq(bookings.id, booking.id));
    return { ok: true as const, booking: fresh, pool, memberCount, matched };
  });
}

export type CancelResult = { ok: true } | { ok: false; code: string; message: string };

export async function cancelBooking(bookingId: string, passengerId: string): Promise<CancelResult> {
  return db.transaction(async (tx) => {
    const [booking] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
    if (!booking || booking.passengerId !== passengerId) {
      return { ok: false as const, code: "NOT_FOUND", message: "Booking not found." };
    }
    if (booking.status !== "pooling" && booking.status !== "assigned") {
      return { ok: false as const, code: "NOT_CANCELLABLE", message: "This ride can no longer be cancelled." };
    }

    await tx
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(bookings.id, booking.id));

    if (booking.poolId) {
      const members = await activeMembers(tx, booking.poolId);
      if (members.length === 0) {
        await tx.update(pools).set({ status: "cancelled" }).where(eq(pools.id, booking.poolId));
      } else {
        await repricePool(tx, booking.poolId);
        // A driver who accepted a now-smaller pool keeps the assignment.
      }
    }
    return { ok: true as const };
  });
}
