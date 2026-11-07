"use client";

/**
 * Browser-side fetch helper. Attaches:
 *  - `Authorization: Bearer …` when the client session mirror holds a token
 *    (cookie-blocked / storage-partitioned contexts)
 *  - `x-csrf-token` echoed from the CSRF cookie (double-submit) or, when no
 *    cookie is readable, from the mirrored token.
 */

import { sessionToken, storedCsrfToken } from "@/lib/client-session";

export function csrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)fp_csrf=([^;]+)/);
  const fromCookie = match ? decodeURIComponent(match[1]!) : "";
  return fromCookie || storedCsrfToken();
}

export interface ApiEnvelope<T> {
  data?: T;
  error?: { code: string; message: string };
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<ApiEnvelope<T>> {
  try {
    const bearer = sessionToken();
    const res = await fetch(path, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: {
        "content-type": "application/json",
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        ...(options.method && options.method !== "GET" ? { "x-csrf-token": csrfToken() } : {}),
        ...(options.body ? { "x-csrf-token": csrfToken() } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const json = (await res.json()) as ApiEnvelope<T>;
    if (!res.ok) return { error: json.error ?? { code: "UNKNOWN", message: "Something went wrong." } };
    return json;
  } catch {
    return { error: { code: "NETWORK", message: "Network error — the server did not respond." } };
  }
}
