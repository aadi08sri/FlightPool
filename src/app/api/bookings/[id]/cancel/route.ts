import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { cancelBooking } from "@/lib/matching";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");

  const { id } = await ctx.params;
  const result = await cancelBooking(id, user.id);
  if (!result.ok) return fail(422, result.code, result.message);
  return ok({ cancelled: true });
}
