import type { NextResponse } from "next/server";

import { appBaseUrl } from "@/lib/env";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/session";

/** Secure cookies everywhere except plain-http local development. */
function secureCookies(): boolean {
  return !appBaseUrl()?.startsWith("http://");
}

/**
 * Sets the session cookie. Without "remember me" it is a browser-session
 * cookie; the token inside still expires after 30 days.
 */
export function setSessionCookie(res: NextResponse, token: string, remember: boolean) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: SESSION_TTL_SECONDS } : {}),
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: secureCookies(), sameSite: "lax", path: "/", maxAge: 0 });
}
