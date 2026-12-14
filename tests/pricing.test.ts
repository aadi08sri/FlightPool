import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDiscount,
  discountBpsForMembers,
  pickupWindowFor,
  quoteForZone,
} from "../src/lib/pricing";

const KORA = { baseFareInr: 299, perKmInr: 18, distanceKm: "9.0" };

test("quoteForZone computes a per-seat fare from base + per-km * distance", () => {
  const q = quoteForZone(KORA, 1);
  assert.equal(q.perSeatInr, 299 + 18 * 9);
  assert.equal(q.baseAmountInr, 461);
});

test("quoteForZone scales linearly with seats", () => {
  assert.equal(quoteForZone(KORA, 3).baseAmountInr, 461 * 3);
});

test("quoteForZone rounds each leg to whole rupees", () => {
  const odd = quoteForZone({ baseFareInr: 449, perKmInr: 13, distanceKm: "52.5" }, 1);
  assert.equal(Number.isInteger(odd.perSeatInr), true);
  assert.equal(odd.perSeatInr, 449 + Math.round(13 * 52.5));
});

test("discountBpsForMembers follows the published pool curve", () => {
  assert.equal(discountBpsForMembers(1), 0);
  assert.equal(discountBpsForMembers(2), 2500);
  assert.equal(discountBpsForMembers(3), 3300);
  assert.equal(discountBpsForMembers(4), 4000);
});

test("discountBpsForMembers caps the curve at four riders", () => {
  assert.equal(discountBpsForMembers(11), 4000);
});

test("discountBpsForMembers gives a solo rider no discount", () => {
  assert.equal(discountBpsForMembers(0), 0);
});

test("applyDiscount rounds down to rupees cleanly", () => {
  const { discountInr, finalInr } = applyDiscount(1000, 2500);
  assert.equal(discountInr, 250);
  assert.equal(finalInr, 750);
});
