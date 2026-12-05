import { exportJWK, generateKeyPair, jwtVerify, type CryptoKey } from "jose";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/agent/token/route";
import { AGENT_AUDIENCE, AGENT_TOKEN_TTL_SECONDS, issueAgentToken } from "@/lib/agent-token";
import { createSessionToken, SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { MemoryStore, setStoreForTesting } from "@/lib/store";

const BASE_URL = "https://home.example.app";
let publicKey: CryptoKey;
let privateJwk: string;

beforeAll(async () => {
  const pair = await generateKeyPair("EdDSA", { crv: "Ed25519", extractable: true });
  publicKey = pair.publicKey;
  privateJwk = JSON.stringify(await exportJWK(pair.privateKey));
});

beforeEach(() => {
  vi.stubEnv("APP_BASE_URL", BASE_URL);
  vi.stubEnv("AGENT_SIGNING_KEY", privateJwk);
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  vi.spyOn(console, "error").mockImplementation(() => {});
  setStoreForTesting(new MemoryStore());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  setStoreForTesting(undefined);
});

describe("issueAgentToken", () => {
  it("signs an EdDSA token the agent can verify with the public key", async () => {
    const now = new Date();
    const issued = await issueAgentToken("owner", now);
    expect(issued).not.toBeNull();

    const { payload, protectedHeader } = await jwtVerify(issued!.token, publicKey, {
      audience: AGENT_AUDIENCE,
      issuer: BASE_URL,
    });
    expect(protectedHeader.alg).toBe("EdDSA");
    expect(payload.sub).toBe("owner");
    expect(payload.jti).toEqual(expect.any(String));
    expect(payload.exp! - payload.iat!).toBe(AGENT_TOKEN_TTL_SECONDS);
    expect(Date.parse(issued!.expiresAt)).toBe(payload.exp! * 1000);
  });

  it("gives every token a different id", async () => {
    const a = await issueAgentToken("owner");
    const b = await issueAgentToken("owner");
    const idOf = async (t: string) => (await jwtVerify(t, publicKey)).payload.jti;
    expect(await idOf(a!.token)).not.toBe(await idOf(b!.token));
  });

  it("returns null when the signing key is missing or not a private Ed25519 JWK", async () => {
    vi.stubEnv("AGENT_SIGNING_KEY", "");
    expect(await issueAgentToken("owner")).toBeNull();
    vi.stubEnv("AGENT_SIGNING_KEY", JSON.stringify({ kty: "OKP", crv: "Ed25519", x: "abc" }));
    expect(await issueAgentToken("owner")).toBeNull();
  });

  it("returns null when APP_BASE_URL is not an origin", async () => {
    vi.stubEnv("APP_BASE_URL", "https://home.example.app/app");
    expect(await issueAgentToken("owner")).toBeNull();
  });
});

describe("session tokens", () => {
  it("round-trips a session", async () => {
    const token = await createSessionToken({ user: "owner", version: 3 });
    expect(await verifySessionToken(token!)).toEqual({ user: "owner", version: 3 });
  });

  it("rejects expired, tampered and foreign tokens", async () => {
    const old = await createSessionToken({ user: "owner", version: 1 }, new Date("2020-01-01"));
    expect(await verifySessionToken(old!)).toBeNull();

    const good = await createSessionToken({ user: "owner", version: 1 });
    const [h, , s] = good!.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", sv: 1 })).toString("base64url");
    expect(await verifySessionToken(`${h}.${forged}.${s}`)).toBeNull();

    vi.stubEnv("SESSION_SECRET", "t".repeat(40));
    expect(await verifySessionToken(good!)).toBeNull();
    expect(await verifySessionToken(undefined)).toBeNull();
  });
});

describe("GET /api/agent/token", () => {
  const request = (cookie?: string) =>
    new NextRequest(`${BASE_URL}/api/agent/token`, cookie ? { headers: { cookie } } : undefined);

  it("refuses requests without a valid session", async () => {
    for (const cookie of [undefined, `${SESSION_COOKIE}=garbage`]) {
      const res = await GET(request(cookie));
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("returns a token for a signed-in owner", async () => {
    const session = await createSessionToken({ user: "owner", version: 0 });
    const res = await GET(request(`${SESSION_COOKIE}=${session}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { token: string; expiresAt: string };
    const { payload } = await jwtVerify(body.token, publicKey, { audience: AGENT_AUDIENCE, issuer: BASE_URL });
    expect(payload.sub).toBe("owner");
  });

  it("answers 503 when the server is not configured", async () => {
    const session = await createSessionToken({ user: "owner", version: 0 });
    vi.stubEnv("AGENT_SIGNING_KEY", "");
    const res = await GET(request(`${SESSION_COOKIE}=${session}`));
    expect(res.status).toBe(503);
  });
});
