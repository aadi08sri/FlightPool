import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { zones } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(12).regex(/^[A-Za-z0-9]+$/, "Code must be alphanumeric."),
  distanceKm: z.number().min(1).max(120),
  baseFareInr: z.number().int().min(50).max(5000),
  perKmInr: z.number().int().min(5).max(100),
});

/** Admin: add a serviceable zone. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch.");

  const admin = await getCurrentUser();
  if (!admin) return fail(401, "UNAUTHENTICATED", "Please sign in.");
  if (admin.role !== "admin") return fail(403, "ADMINS_ONLY", "Admin access required.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(422, "VALIDATION", first?.message ?? "Check the zone details.");
  }

  const input = parsed.data;
  try {
    const [zone] = await db
      .insert(zones)
      .values({
        name: input.name,
        code: input.code.toUpperCase(),
        distanceKm: input.distanceKm.toFixed(1),
        baseFareInr: input.baseFareInr,
        perKmInr: input.perKmInr,
        active: true,
      })
      .returning();
    return ok({ zone }, { status: 201 });
  } catch {
    return fail(409, "CODE_TAKEN", "A zone with that code already exists.");
  }
}
