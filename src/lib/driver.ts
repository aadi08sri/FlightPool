import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, driverProfiles, pools } from "@/db/schema";
import { generateOtp } from "@/lib/ids";

/**
 * Driver-side ride lifecycle:
 *   forming ──acceptPool──▶ assigned ──startPool(otp)──▶ active ──completePool──▶ completed
 */

export type DriverActionResult = { ok: true } | { ok: false; code: string; message: string };

async function poolSeatLoad(poolId: string): Promise<number> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${bookings.seats}), 0)::int` })
    .from(bookings)
    .where(and(eq(bookings.poolId, poolId), ne(bookings.status, "cancelled")));
  return row?.used ?? 0;
}

export async function acceptPool(driverId: string, poolId: string): Promise<DriverActionResult> {
  const [profile] = await db.select().from(driverProfiles).where(eq(driverProfiles.userId, driverId)).limit(1);
  if (!profile) return { ok: false, code: "NO_PROFILE", message: "Driver profile not found." };
  if (!profile.isOnline) return { ok: false, code: "OFFLINE", message: "Go online before accepting rides." };

  const [pool] = await db.select().from(pools).where(eq(pools.id, poolId)).limit(1);
  if (!pool || pool.status !== "forming") {
    return { ok: false, code: "POOL_NOT_AVAILABLE", message: "This pool is no longer available." };
  }

  const load = await poolSeatLoad(poolId);
  if (load > profile.seatCapacity) {
    return { ok: false, code: "OVER_CAPACITY", message: `This pool needs ${load} seats but your vehicle seats ${profile.seatCapacity}.` };
  }

  const busy = await db
    .select({ id: pools.id })
    .from(pools)
    .where(and(eq(pools.driverId, driverId), inArray(pools.status, ["assigned", "active"])))
    .limit(1);
  if (busy.length > 0) {
    return { ok: false, code: "DRIVER_BUSY", message: "Finish your current ride before accepting another pool." };
  }

  const otp = generateOtp();
  await db
    .update(pools)
    .set({ driverId, status: "assigned", otp, otpIssuedAt: new Date(), assignedAt: new Date() })
    .where(eq(pools.id, poolId));
  await db
    .update(bookings)
    .set({ status: "assigned" })
    .where(and(eq(bookings.poolId, poolId), eq(bookings.status, "pooling")));

  return { ok: true };
}

export async function startPool(driverId: string, poolId: string, otp: string): Promise<DriverActionResult> {
  const [pool] = await db.select().from(pools).where(eq(pools.id, poolId)).limit(1);
  if (!pool || pool.driverId !== driverId) {
    return { ok: false, code: "NOT_FOUND", message: "Assigned pool not found." };
  }
  if (pool.status !== "assigned") {
    return { ok: false, code: "BAD_STATE", message: "This ride is not waiting for pickup verification." };
  }
  if (!pool.otp || pool.otp !== otp.trim()) {
    return { ok: false, code: "INVALID_OTP", message: "That OTP does not match. Ask the rider to re-check their app." };
  }

  await db.update(pools).set({ status: "active", startedAt: new Date() }).where(eq(pools.id, poolId));
  await db
    .update(bookings)
    .set({ status: "in_ride" })
    .where(and(eq(bookings.poolId, poolId), eq(bookings.status, "assigned")));
  return { ok: true };
}

export async function completePool(driverId: string, poolId: string): Promise<DriverActionResult> {
  const [pool] = await db.select().from(pools).where(eq(pools.id, poolId)).limit(1);
  if (!pool || pool.driverId !== driverId) {
    return { ok: false, code: "NOT_FOUND", message: "Assigned pool not found." };
  }
  if (pool.status !== "active") {
    return { ok: false, code: "BAD_STATE", message: "Only an in-progress ride can be completed." };
  }

  await db.update(pools).set({ status: "completed", completedAt: new Date() }).where(eq(pools.id, poolId));
  await db
    .update(bookings)
    .set({ status: "completed" })
    .where(and(eq(bookings.poolId, poolId), eq(bookings.status, "in_ride")));
  return { ok: true };
}
