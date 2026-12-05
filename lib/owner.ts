import { createHash, timingSafeEqual } from "node:crypto";

import bcrypt from "bcryptjs";
import { Secret, TOTP } from "otpauth";

export type LoginResult = "ok" | "invalid" | "totp_required" | "not_configured";

// Compared against when the username is wrong, so a wrong username costs
// the same bcrypt time as a wrong password. Hash of a random throwaway value.
const DUMMY_HASH = "$2b$12$Zpv6ti1UshgpYtPS/Bh/Keo.55H5AXhfIYJBZiapBYUhKRHgLFMWi";

function sameString(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function totpEnabled(): boolean {
  return Boolean(process.env.OWNER_TOTP_SECRET);
}

/** Checks the owner's credentials. Error results never say which part was wrong. */
export async function checkOwnerLogin(username: string, password: string, code?: string): Promise<LoginResult> {
  const owner = process.env.OWNER_USERNAME;
  const hash = process.env.OWNER_PASSWORD_HASH;
  if (!owner || !hash) {
    console.error("Owner: OWNER_USERNAME and OWNER_PASSWORD_HASH must be set; login is unavailable");
    return "not_configured";
  }

  const userOk = sameString(username, owner);
  const passwordOk = await bcrypt.compare(password, userOk ? hash : DUMMY_HASH);
  if (!userOk || !passwordOk) return "invalid";

  const secret = process.env.OWNER_TOTP_SECRET;
  if (!secret) return "ok";
  if (!code) return "totp_required";
  try {
    const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
    return totp.validate({ token: code.replace(/\s/g, ""), window: 1 }) !== null ? "ok" : "invalid";
  } catch (err) {
    console.error("Owner: OWNER_TOTP_SECRET is not valid base32", { error: (err as Error).message });
    return "not_configured";
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}
