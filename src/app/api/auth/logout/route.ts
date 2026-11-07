import type { NextRequest } from "next/server";
import { clearAuthCookies, revokeCurrentSession } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * Logout is a mutation, so it passes through the double-submit CSRF check.
 * The session row is deleted server-side first (the token is dead even if a
 * browser later fails to evict a partitioned cookie), then cookies expired
 * with attribute-matched Set-Cookie headers.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  await revokeCurrentSession();
  await clearAuthCookies();
  return ok({ signedOut: true });
}
