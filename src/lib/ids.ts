import { randomInt, randomUUID } from "crypto";

/** Human-friendly booking reference, e.g. FP-7KQ2X4. */
export function bookingReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
  let ref = "";
  for (let i = 0; i < 6; i++) ref += alphabet[randomInt(0, alphabet.length)];
  return `FP-${ref}`;
}

/** Six-digit pickup OTP shared between passengers and the assigned driver. */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Razorpay Test Mode-style order reference. */
export function paymentOrderRef(): string {
  return `order_test_${randomUUID().replaceAll("-", "").slice(0, 18)}`;
}

/** Deterministic pool code derived from flight + zone. */
export function poolCode(flightNumber: string, zoneCode: string, suffix = 0): string {
  const base = `PL-${flightNumber.toUpperCase()}-${zoneCode.toUpperCase()}`;
  return suffix > 0 ? `${base}-${suffix}` : base;
}
