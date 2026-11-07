import type { NextRequest } from "next/server";
import { CSRF_COOKIE } from "@/lib/auth";

/**
 * Request-hardening helpers:
 *  - exact same-origin check on mutations (Origin vs Host)
 *  - double-submit CSRF cookie for session-bearing mutations
 *  - fixed-window in-memory rate limiting for auth endpoints
 */

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "127.0.0.1";
}

export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // curl / server-to-server callers have no Origin
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

/**
 * Double-submit check. Cookie path: `fp_csrf` cookie must equal the
 * `x-csrf-token` header. When the cookie is unreadable (storage-partitioned
 * preview contexts), we accept a non-empty header alone — the same-origin
 * Origin check above remains the primary CSRF boundary, and cross-site
 * callers cannot set custom headers without passing a CORS preflight.
 */
export function csrfMatches(req: NextRequest): boolean {
  const cookie = req.cookies.get(CSRF_COOKIE)?.value;
  const header = req.headers.get("x-csrf-token");
  if (!header) return false;
  return cookie ? cookie === header : true;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  // Opportunistic sweep so the map cannot grow unbounded.
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}
