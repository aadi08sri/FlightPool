/**
 * Deterministic pricing engine.
 *
 * fare/seat  = zone.baseFare + zone.perKm * distanceKm
 * base       = seats * fare/seat
 * discount   = pool-size curve: 1 → 0% · 2 → 25% · 3 → 33% · 4+ → 40%
 *
 * Pure functions — covered by unit tests (npm run test once vitest is set up
 * locally; see tests/pricing.test.ts).
 */

export interface ZoneRateLike {
  baseFareInr: number;
  perKmInr: number;
  distanceKm: string | number;
}

export interface Quote {
  perSeatInr: number;
  baseAmountInr: number;
  distanceKm: number;
}

export function quoteForZone(zone: ZoneRateLike, seats: number): Quote {
  const distanceKm = Number(zone.distanceKm);
  const perSeatInr = zone.baseFareInr + Math.round(zone.perKmInr * distanceKm);
  return { perSeatInr, baseAmountInr: perSeatInr * seats, distanceKm };
}

/** Discount curve in basis points (10000 bps = 100%). */
export function discountBpsForMembers(memberCount: number): number {
  if (memberCount >= 4) return 4000;
  if (memberCount === 3) return 3300;
  if (memberCount === 2) return 2500;
  return 0;
}

export function applyDiscount(baseInr: number, bps: number): { discountInr: number; finalInr: number } {
  const discountInr = Math.round((baseInr * bps) / 10_000);
  return { discountInr, finalInr: baseInr - discountInr };
}

/** Driver payout share of rider fares; the platform keeps the remainder. */
export const DRIVER_SHARE_BPS = 8000;

export interface PickupWindowArgs {
  direction: "to_airport" | "from_airport";
  flightDepartsAt: Date;
  flightArrivesAt: Date;
  distanceKm: number;
}

/** Deterministic pickup window derivation from flight + zone geometry. */
export function pickupWindowFor(args: PickupWindowArgs): { start: Date; end: Date } {
  const MIN = 60_000;
  let center: number;
  if (args.direction === "from_airport") {
    // Land, deplane, collect bags: wheels-down + 20 minutes.
    center = args.flightArrivesAt.getTime() + 20 * MIN;
  } else {
    // Leave home early enough: drive time estimate + 75 min airport buffer.
    const driveMinutes = Math.round(20 + args.distanceKm * 1.6);
    center = args.flightDepartsAt.getTime() - (75 + driveMinutes) * MIN;
  }
  return { start: new Date(center - 15 * MIN), end: new Date(center + 15 * MIN) };
}
