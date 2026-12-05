/**
 * Server-only configuration. Each getter returns null and logs when its
 * variable is missing or malformed, so callers can answer with a controlled
 * "not configured" response instead of crashing.
 */

export function appBaseUrl(): string | null {
  const raw = process.env.APP_BASE_URL;
  if (!raw) {
    console.error("Env: APP_BASE_URL is not set; agent tokens are unavailable");
    return null;
  }
  try {
    const url = new URL(raw);
    if (url.pathname !== "/" || url.search || url.hash) throw new Error("not an origin");
    return url.origin;
  } catch {
    console.error("Env: APP_BASE_URL must be an origin such as https://homecloud.vercel.app");
    return null;
  }
}

export function sessionSecret(): Uint8Array | null {
  const raw = process.env.SESSION_SECRET;
  if (!raw || raw.length < 32) {
    console.error("Env: SESSION_SECRET must be at least 32 characters; sessions are unavailable");
    return null;
  }
  return new TextEncoder().encode(raw);
}

export function agentSigningKey(): JsonWebKey | null {
  const raw = process.env.AGENT_SIGNING_KEY;
  if (!raw) {
    console.error("Env: AGENT_SIGNING_KEY is not set; agent tokens are unavailable");
    return null;
  }
  try {
    const jwk: unknown = JSON.parse(raw);
    if (isEd25519PrivateJwk(jwk)) return jwk;
  } catch {
    // Reported below without echoing the secret.
  }
  console.error("Env: AGENT_SIGNING_KEY must be an Ed25519 private JWK (run pnpm setup-secrets)");
  return null;
}

function isEd25519PrivateJwk(v: unknown): v is JsonWebKey {
  if (typeof v !== "object" || v === null) return false;
  const jwk = v as Record<string, unknown>;
  return jwk.kty === "OKP" && jwk.crv === "Ed25519" && typeof jwk.d === "string" && typeof jwk.x === "string";
}
