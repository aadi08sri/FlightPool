import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, payments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { paymentOrderRef } from "@/lib/ids";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Razorpay Test Mode simulation. The capture is idempotent: a booking always
 * has at most one payment row, and re-paying a captured booking returns the
 * existing record instead of charging again.
 */
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");

  const { id } = await ctx.params;
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
  if (!booking || booking.passengerId !== user.id) return fail(404, "NOT_FOUND", "Booking not found.");
  if (booking.status === "cancelled") return fail(422, "CANCELLED", "This booking was cancelled.");

  const [existing] = await db.select().from(payments).where(eq(payments.bookingId, booking.id)).limit(1);
  if (existing?.status === "captured") return ok({ payment: existing, alreadyPaid: true });

  const [payment] = existing
    ? await db
        .update(payments)
        .set({ status: "captured", amountInr: booking.finalAmountInr, capturedAt: new Date() })
        .where(eq(payments.id, existing.id))
        .returning()
    : await db
        .insert(payments)
        .values({
          bookingId: booking.id,
          orderRef: paymentOrderRef(),
          amountInr: booking.finalAmountInr,
          status: "captured",
          method: "card_test",
          capturedAt: new Date(),
        })
        .returning();

  return ok({ payment, alreadyPaid: false });
}
