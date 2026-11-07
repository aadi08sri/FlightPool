import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  action: z.enum(["investigate", "resolve"]),
  note: z.string().trim().max(1000).optional(),
});

/** Admin: triage an SOS / dispute report. */
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch.");

  const admin = await getCurrentUser();
  if (!admin) return fail(401, "UNAUTHENTICATED", "Please sign in.");
  if (admin.role !== "admin") return fail(403, "ADMINS_ONLY", "Admin access required.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "VALIDATION", "Invalid action.");

  const { id } = await ctx.params;
  const [report] = await db
    .update(reports)
    .set({
      status: parsed.data.action === "resolve" ? "resolved" : "investigating",
      resolutionNote: parsed.data.note ?? null,
      resolvedAt: parsed.data.action === "resolve" ? new Date() : null,
    })
    .where(eq(reports.id, id))
    .returning();

  if (!report) return fail(404, "NOT_FOUND", "Report not found.");
  return ok({ report });
}
