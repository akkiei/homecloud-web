import { randomUUID } from "node:crypto";

import { importJWK, SignJWT, type CryptoKey } from "jose";

import { agentSigningKey, appBaseUrl } from "@/lib/env";

/** Must match auth.Audience in the agent. */
export const AGENT_AUDIENCE = "homecloud-agent";
/** Must not exceed auth.MaxTokenLifetime in the agent. */
export const AGENT_TOKEN_TTL_SECONDS = 15 * 60;

export type AgentToken = {
  token: string;
  expiresAt: string;
};

let cachedKey: { jwk: string; key: CryptoKey } | null = null;

async function signingKey(): Promise<CryptoKey | null> {
  const jwk = agentSigningKey();
  if (!jwk) return null;
  const fingerprint = JSON.stringify(jwk);
  if (cachedKey?.jwk !== fingerprint) {
    const key = await importJWK(jwk as Parameters<typeof importJWK>[0], "EdDSA");
    if (key instanceof Uint8Array) {
      console.error("AgentToken: AGENT_SIGNING_KEY imported as a symmetric key");
      return null;
    }
    cachedKey = { jwk: fingerprint, key };
  }
  return cachedKey.key;
}

/**
 * Issues a short-lived EdDSA access token that the laptop agent verifies with
 * the matching public key. Returns null when the server is not configured.
 */
export async function issueAgentToken(subject: string, now = new Date()): Promise<AgentToken | null> {
  const [key, issuer] = [await signingKey(), appBaseUrl()];
  if (!key || !issuer) return null;

  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + AGENT_TOKEN_TTL_SECONDS;
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "EdDSA", typ: "JWT" })
    .setSubject(subject)
    .setAudience(AGENT_AUDIENCE)
    .setIssuer(issuer)
    .setJti(randomUUID())
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(key);
  return { token, expiresAt: new Date(exp * 1000).toISOString() };
}
