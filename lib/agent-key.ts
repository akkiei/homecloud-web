import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import type { Store } from "@/lib/store";

export function hashAgentKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function newAgentKey(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Checks "Authorization: Bearer <agent key>" against the stored SHA-256 hash
 * in constant time. Only the hash is stored, so a Redis leak does not reveal
 * the key.
 */
export async function isAgentRequest(request: Request, store: Store): Promise<boolean> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const stored = await store.getAgentKeyHash();
  if (!stored) return false;
  const given = Buffer.from(hashAgentKey(header.slice("Bearer ".length)), "hex");
  const expected = Buffer.from(stored, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
