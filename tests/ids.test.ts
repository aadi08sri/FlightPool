import { describe, expect, it } from "vitest";
import { bookingReference, generateOtp, paymentOrderRef, poolCode } from "@/lib/ids";

describe("ids", () => {
  it("bookingReference is non-ambiguous and prefixed", () => {
    for (let i = 0; i < 200; i++) {
      const ref = bookingReference();
      expect(ref).toMatch(/^FP-[A-HJ-NP-Z2-9]{6}$/); // no 0/O/1/I
    }
  });

  it("generateOtp is always a 6-digit string", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const otp = generateOtp();
      expect(otp).toMatch(/^\d{6}$/);
      seen.add(otp);
    }
    // A birthday-paradox sanity check that it is actually random.
    expect(seen.size).toBeGreaterThan(400);
  });

  it("paymentOrderRef uses the test-mode namespace and is unique", () => {
    const a = paymentOrderRef();
    const b = paymentOrderRef();
    expect(a).toMatch(/^order_test_[0-9a-f]{18}$/);
    expect(a).not.toBe(b);
  });

  it("poolCode is deterministic with a collision suffix", () => {
    expect(poolCode("6e-2214", "indi")).toBe("PL-6E-2214-INDI");
    expect(poolCode("6E-2214", "INDI", 3)).toBe("PL-6E-2214-INDI-3");
  });
});
