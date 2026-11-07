import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  baseFareInr: z.number().int().min(50).max(5000).optional(),
  perKmInr: z.number().int().min(5).max(100).optional(),
  active: z.boolean().optional(),
});

/** Admin: fare management for a zone. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch.");

  const admin = await getCurrentUser();
  if (!admin) return fail(401, "UNAUTHENTICATED", "Please sign in.");
  if (admin.role !== "admin") return fail(403, "ADMINS_ONLY", "Admin access required.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "VALIDATION", "Check the fare values.");

  const { id } = await ctx.params;
  const [zone] = await db.update(zones).set(parsed.data).where(eq(zones.id, id)).returning();
  if (!zone) return fail(404, "NOT_FOUND", "Zone not found.");
  return ok({ zone });
}
