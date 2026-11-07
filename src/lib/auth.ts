import { cache } from "react";
import { cookies, headers } from "next/headers";
import { and, eq, lt } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { sessions, users, type SafeUser, type User } from "@/db/schema";

export const SESSION_COOKIE = "fp_session";
export const CSRF_COOKIE = "fp_csrf";

/** Short-lived session: 2 hours, stored in an HttpOnly cookie. */
export const SESSION_TTL_SECONDS = 60 * 60 * 2;

function secretKey(): Uint8Array {
  return new TextEncoder().encode(
    process.env.JWT_SECRET ?? "flightpool-local-dev-secret-change-in-production",
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Never leak passwordHash — always project to this shape. */
export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

function cookieOptions(httpOnly: boolean) {
  const secure = process.env.NODE_ENV === "production";
  return {
    httpOnly,
    sameSite: secure ? ("none" as const) : ("lax" as const),
    secure,
    partitioned: secure,
    path: "/",
  };
}

export interface IssuedSession {
  token: string;
  csrfToken: string;
}

/**
 * Issues a session: registers it in the `sessions` table (so logout can
 * revoke it server-side, even if a browser fails to clear the cookie), signs
 * a JWT carrying that row id as `jti`, sets the cookies, and returns the raw
 * tokens for the client's Bearer fallback.
 *
 * Production cookies use SameSite=None + Secure + Partitioned (CHIPS) so the
 * session survives third-party preview iframes; local dev stays Lax over http.
 * CSRF safety is enforced independently by the Origin check + double-submit
 * token, not by SameSite.
 */
export async function issueSession(userId: string): Promise<IssuedSession> {
  const jar = await cookies();
  const jti = crypto.randomUUID();
  const csrfToken = crypto.randomUUID().replaceAll("-", "");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  // Opportunistic sweep of this user's expired rows, then register the session.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  await db.insert(sessions).values({ id: jti, userId, expiresAt });

  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());

  jar.set(SESSION_COOKIE, token, { ...cookieOptions(true), maxAge: SESSION_TTL_SECONDS });
  jar.set(CSRF_COOKIE, csrfToken, { ...cookieOptions(false), maxAge: SESSION_TTL_SECONDS });

  return { token, csrfToken };
}

/** Reads the bearer/cookie token off the current request. */
async function readRequestToken(): Promise<string | undefined> {
  try {
    const jar = await cookies();
    const cookieToken = jar.get(SESSION_COOKIE)?.value;
    if (cookieToken) return cookieToken;
    const headerList = await headers();
    const auth = headerList.get("authorization");
    if (auth?.startsWith("Bearer ")) return auth.slice(7).trim() || undefined;
  } catch {
    /* called outside a request scope */
  }
  return undefined;
}

/**
 * Clears cookies using the exact attributes they were set with (name/path/
 * domain plus matching SameSite/Secure/Partitioned), which is what modern
 * browsers require to actually evict CHIPS-partitioned cookies.
 */
export async function clearAuthCookies(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { ...cookieOptions(true), maxAge: 0 });
  jar.set(CSRF_COOKIE, "", { ...cookieOptions(false), maxAge: 0 });
}

/**
 * Revokes the current session server-side. After this, the JWT is dead even
 * if its cookie still lingers in some browser corner case.
 */
export async function revokeCurrentSession(): Promise<void> {
  const token = await readRequestToken();
  if (!token) return;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (payload.jti) await db.delete(sessions).where(eq(sessions.id, payload.jti));
  } catch {
    /* expired/malformed tokens are already harmless */
  }
}

/**
 * Loads the current user from Postgres on every request (cached per render).
 * Roles and statuses are always read from the database — never trusted from
 * a token claim or any client-supplied value.
 *
 * Token sources, in order: HttpOnly session cookie, then an
 * `Authorization: Bearer` header (fallback for storage-partitioned contexts
 * where the browser will not persist third-party cookies).
 */
export const getCurrentUser = cache(async (): Promise<SafeUser | null> => {
  const token = await readRequestToken();
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || !payload.jti) return null;

    // The session must still exist server-side (not revoked / not expired),
    // and the account must be active — both read fresh from Postgres.
    const [row] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        status: users.status,
        phone: users.phone,
        createdAt: users.createdAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.id, payload.jti),
          eq(sessions.userId, payload.sub),
          eq(users.status, "active"),
        ),
      )
      .limit(1);

    if (!row || row.expiresAt < new Date()) return null;
    return { id: row.id, name: row.name, email: row.email, role: row.role, status: row.status, phone: row.phone, createdAt: row.createdAt };
  } catch {
    return null;
  }
});
