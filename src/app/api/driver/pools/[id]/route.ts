import type { NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { acceptPool, completePool, startPool } from "@/lib/driver";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("start"), otp: z.string().trim().regex(/^\d{6}$/, "OTP is a 6-digit code.") }),
  z.object({ action: z.literal("complete") }),
]);

/** Driver ride-lifecycle actions on a pool. */
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");
  if (user.role !== "driver") return fail(403, "DRIVERS_ONLY", "Only driver accounts can operate pools.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(422, "VALIDATION", first?.message ?? "Invalid action.");
  }

  const { id } = await ctx.params;
  const result =
    parsed.data.action === "accept"
      ? await acceptPool(user.id, id)
      : parsed.data.action === "start"
        ? await startPool(user.id, id, parsed.data.otp)
        : await completePool(user.id, id);

  if (!result.ok) {
    const status = result.code === "NOT_FOUND" ? 404 : 422;
    return fail(status, result.code, result.message);
  }
  return ok({ done: parsed.data.action });
}
