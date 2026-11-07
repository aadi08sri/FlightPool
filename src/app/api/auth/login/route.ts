import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { issueSession, normalizeEmail, toSafeUser, verifyPassword } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(72),
});

/** Shared login for passengers, drivers and the seeded admin. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return fail(403, "BAD_ORIGIN", "Cross-origin sign-in is not allowed.");

  const rl = rateLimit(`login:${clientIp(req)}`, 10, 60_000);
  if (!rl.allowed) return fail(429, "RATE_LIMITED", `Too many attempts. Retry in ${rl.retryAfterSec}s.`);

  const body = await readJson(req);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return fail(422, "VALIDATION", "Enter a valid email and password.");

  const email = normalizeEmail(parsed.data.email);
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  // Generic message on purpose — no account-existence oracle.
  if (!user) return fail(401, "INVALID_CREDENTIALS", "Invalid email or password.");

  const matches = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!matches) return fail(401, "INVALID_CREDENTIALS", "Invalid email or password.");

  if (user.status !== "active") {
    return fail(403, "ACCOUNT_SUSPENDED", "This account is suspended. Contact support@flightpool.app.");
  }

  const session = await issueSession(user.id);
  return ok({ user: toSafeUser(user), session });
}
