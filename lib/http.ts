import type { NextRequest } from "next/server";

import { appBaseUrl } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken, type Session } from "@/lib/session";
import { getStore, type Store } from "@/lib/store";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200, headers: HeadersInit = {}) {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export function error(code: string, status: number, headers: HeadersInit = {}) {
  return json({ error: code }, status, headers);
}

/** Answers 503 when the store is not configured. */
export function requireStore(): Store | Response {
  return getStore() ?? error("not_configured", 503);
}

/**
 * Returns the signed-in session, or null. A session is valid only while its
 * version matches hc:sessionVersion, which "sign out everywhere" increments.
 */
export async function getSession(request: NextRequest, store: Store): Promise<Session | null> {
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return session.version === (await store.getSessionVersion()) ? session : null;
}

/**
 * Refuses state-changing browser requests from other sites. SameSite=Lax
 * already keeps the session cookie off cross-site POSTs; this also covers
 * login CSRF, where no cookie is involved yet.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const expected = appBaseUrl();
  return origin !== null && expected !== null && origin === expected;
}

/** Client IP as seen by Vercel's proxy. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

/** Parses a JSON body, returning null for anything that is not a JSON object. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  try {
    const body: unknown = await request.json();
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
