import { describe, expect, it } from "vitest";
import {
  applyDiscount,
  discountBpsForMembers,
  pickupWindowFor,
  quoteForZone,
} from "@/lib/pricing";

/**
 * The pricing engine is the money path of the product — it never touches I/O
 * so it can be verified exhaustively here.
 */

const KORA = { baseFareInr: 299, perKmInr: 18, distanceKm: "9.0" };

describe("quoteForZone", () => {
  it("computes a per-seat fare from base + per-km × distance", () => {
    const q = quoteForZone(KORA, 1);
    expect(q.perSeatInr).toBe(299 + 18 * 9); // 461
    expect(q.baseAmountInr).toBe(461);
  });

  it("scales linearly with seats", () => {
    expect(quoteForZone(KORA, 3).baseAmountInr).toBe(461 * 3);
  });

  it("rounds each leg to whole rupees", () => {
    const odd = quoteForZone({ baseFareInr: 449, perKmInr: 13, distanceKm: "52.5" }, 1);
    expect(Number.isInteger(odd.perSeatInr)).toBe(true);
    expect(odd.perSeatInr).toBe(449 + Math.round(13 * 52.5));
  });
});

describe("discountBpsForMembers", () => {
  it("follows the published pool curve", () => {
    expect(discountBpsForMembers(1)).toBe(0);
    expect(discountBpsForMembers(2)).toBe(2500);
    expect(discountBpsForMembers(3)).toBe(3300);
    expect(discountBpsForMembers(4)).toBe(4000);
  });

  it("caps the curve at four riders", () => {
    expect(discountBpsForMembers(11)).toBe(4000);
  });

  it("gives a solo rider no discount", () => {
    expect(discountBpsForMembers(0)).toBe(0);
  });
});

describe("applyDiscount", () => {
  it("applies basis points and returns a non-negative final", () => {
    expect(applyDiscount(1000, 2500)).toEqual({ discountInr: 250, finalInr: 750 });
    expect(applyDiscount(461, 4000)).toEqual({ discountInr: 184, finalInr: 277 });
    expect(applyDiscount(461, 0)).toEqual({ discountInr: 0, finalInr: 461 });
  });
});

describe("pickupWindowFor", () => {
  const dep = new Date("2026-10-24T18:00:00Z");
  const arr = new Date("2026-10-24T20:00:00Z");

  it("centers arrivals 20 minutes after wheels-down with a ±15 min window", () => {
    const w = pickupWindowFor({ direction: "from_airport", flightDepartsAt: dep, flightArrivesAt: arr, distanceKm: 9 });
    expect(w.start.toISOString()).toBe("2026-10-24T20:05:00.000Z");
    expect(w.end.toISOString()).toBe("2026-10-24T20:35:00.000Z");
  });

  it("leaves for departures with drive time + 75 min airport buffer", () => {
    // driveMinutes = round(20 + 9 × 1.6) = 34; offset = 75 + 34 = 109 min
    const w = pickupWindowFor({ direction: "to_airport", flightDepartsAt: dep, flightArrivesAt: arr, distanceKm: 9 });
    expect(w.end.getTime() - w.start.getTime()).toBe(30 * 60_000);
    const center = new Date(dep.getTime() - 109 * 60_000);
    expect(w.start.getTime()).toBe(center.getTime() - 15 * 60_000);
  });

  it("longer distances pull departure pickups earlier", () => {
    const near = pickupWindowFor({ direction: "to_airport", flightDepartsAt: dep, flightArrivesAt: arr, distanceKm: 5 });
    const far = pickupWindowFor({ direction: "to_airport", flightDepartsAt: dep, flightArrivesAt: arr, distanceKm: 50 });
    expect(far.start.getTime()).toBeLessThan(near.start.getTime());
  });
});
