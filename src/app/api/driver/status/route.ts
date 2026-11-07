import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { driverProfiles } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { csrfMatches, isSameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({ isOnline: z.boolean() });

/** Driver availability toggle. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin requests are not allowed.");
  if (!csrfMatches(req)) return fail(403, "CSRF_MISMATCH", "Security token mismatch. Refresh the page and try again.");

  const user = await getCurrentUser();
  if (!user) return fail(401, "UNAUTHENTICATED", "Please sign in.");
  if (user.role !== "driver") return fail(403, "DRIVERS_ONLY", "Only driver accounts can change availability.");

  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, "VALIDATION", "Invalid availability payload.");

  const [profile] = await db
    .update(driverProfiles)
    .set({ isOnline: parsed.data.isOnline })
    .where(eq(driverProfiles.userId, user.id))
    .returning();

  return ok({ profile });
}
