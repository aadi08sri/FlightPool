import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({ action: z.enum(["suspend", "activate"]) });

/** Admin: suspend or reinstate a non-admin account. */
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch.");

  const admin = await getCurrentUser();
  if (!admin) return fail(401, "UNAUTHENTICATED", "Please sign in.");
  if (admin.role !== "admin") return fail(403, "ADMINS_ONLY", "Admin access required.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "VALIDATION", "Invalid action.");

  const { id } = await ctx.params;
  if (id === admin.id) return fail(422, "SELF_ACTION", "You cannot change your own account status.");

  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) return fail(404, "NOT_FOUND", "User not found.");
  if (target.role === "admin") return fail(422, "PROTECTED", "Admin accounts cannot be suspended from the console.");

  const status = parsed.data.action === "suspend" ? "suspended" : "active";
  const [updated] = await db.update(users).set({ status }).where(eq(users.id, id)).returning();
  return ok({ user: { id: updated.id, status: updated.status } });
}
