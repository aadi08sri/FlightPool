import test from "node:test";
import assert from "node:assert/strict";
import { bookingReference, generateOtp, paymentOrderRef, poolCode } from "../src/lib/ids";

test("bookingReference is non-ambiguous and prefixed", () => {
  for (let i = 0; i < 200; i++) {
    const ref = bookingReference();
    assert.match(ref, /^FP-[A-HJ-NP-Z2-9]{6}$/);
  }
});

test("generateOtp is always a 6-digit string", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const otp = generateOtp();
    assert.match(otp, /^\d{6}$/);
    seen.add(otp);
  }
  assert.ok(seen.size > 400);
});

test("paymentOrderRef uses the test-mode namespace and is unique", () => {
  const a = paymentOrderRef();
  const b = paymentOrderRef();
  assert.match(a, /^order_test_[0-9a-f]{18}$/);
  assert.notEqual(a, b);
});

test("poolCode is deterministic with a collision suffix", () => {
  assert.equal(poolCode("6e-2214", "indi"), "PL-6E-2214-INDI");
  assert.equal(poolCode("6E-2214", "INDI", 3), "PL-6E-2214-INDI-3");
});
