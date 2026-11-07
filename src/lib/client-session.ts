"use client";

/**
 * Client-side session mirror.
 *
 * The server sets HttpOnly session cookies on login/register. In storage-
 * partitioned contexts (e.g. a third-party <iframe> preview, where browsers
 * reject or isolate cookies), we mirror the issued token in sessionStorage
 * and send it as `Authorization: Bearer` so authenticated fetches keep
 * working. The cookie remains the primary mechanism; this is a fallback —
 * sessionStorage is tab-scoped and cleared when the tab closes.
 */

const TOKEN_KEY = "fp_session_token";
const CSRF_KEY = "fp_csrf_token";

export function saveSession(token: string, csrfToken: string): void {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(CSRF_KEY, csrfToken);
  } catch {
    /* storage unavailable — cookie path still works */
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(CSRF_KEY);
  } catch {
    /* ignore */
  }
}

export function sessionToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function storedCsrfToken(): string {
  try {
    return sessionStorage.getItem(CSRF_KEY) ?? "";
  } catch {
    return "";
  }
}
