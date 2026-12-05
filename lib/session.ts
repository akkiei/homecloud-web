import { jwtVerify, SignJWT, errors as joseErrors } from "jose";

import { sessionSecret } from "@/lib/env";

export const SESSION_COOKIE = "hc_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const ISSUER = "homecloud-web";
const AUDIENCE = "homecloud-session";

export type Session = {
  user: string;
  /** Compared with hc:sessionVersion in Redis once login lands (M4). */
  version: number;
};

/** Signs a session token for the cookie. Login (M4) is the only caller in production. */
export async function createSessionToken(session: Session, now = new Date()): Promise<string | null> {
  const key = sessionSecret();
  if (!key) return null;
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ sv: session.version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.user)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(iat + SESSION_TTL_SECONDS)
    .sign(key);
}

/** Returns the session for a cookie value, or null when it is missing or invalid. */
export async function verifySessionToken(token: string | undefined, now = new Date()): Promise<Session | null> {
  if (!token) return null;
  const key = sessionSecret();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
      currentDate: now,
      requiredClaims: ["sub", "exp"],
    });
    if (typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
    return { user: payload.sub, version: payload.sv };
  } catch (err) {
    if (!(err instanceof joseErrors.JOSEError)) {
      console.error("Session: unexpected verification failure", { error: (err as Error).message });
    }
    return null;
  }
}
