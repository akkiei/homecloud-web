import bcrypt from "bcryptjs";
import { exportJWK, generateKeyPair } from "jose";
import { NextRequest } from "next/server";
import { Secret, TOTP } from "otpauth";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as heartbeat } from "@/app/api/agent/heartbeat/route";
import { POST as offline } from "@/app/api/agent/offline/route";
import { POST as agentPair } from "@/app/api/agent/pair/route";
import { GET as token } from "@/app/api/agent/token/route";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logoutAll } from "@/app/api/auth/logout-all/route";
import { GET as me } from "@/app/api/auth/me/route";
import { POST as pairCode } from "@/app/api/devices/pair-code/route";
import { GET as status } from "@/app/api/status/route";
import { MemoryLimiter, setLimitersForTesting } from "@/lib/ratelimit";
import { SESSION_COOKIE } from "@/lib/session";
import { MemoryStore, setStoreForTesting } from "@/lib/store";

const BASE = "http://localhost:3000";
const PASSWORD = "correct horse battery staple";
let passwordHash: string;
let signingJwk: string;
let publicX: string;
let store: MemoryStore;

beforeAll(async () => {
  passwordHash = await bcrypt.hash(PASSWORD, 4);
  const pair = await generateKeyPair("EdDSA", { crv: "Ed25519", extractable: true });
  signingJwk = JSON.stringify(await exportJWK(pair.privateKey));
  publicX = (await exportJWK(pair.publicKey)).x!;
});

beforeEach(() => {
  vi.stubEnv("APP_BASE_URL", BASE);
  vi.stubEnv("SESSION_SECRET", "s".repeat(40));
  vi.stubEnv("AGENT_SIGNING_KEY", signingJwk);
  vi.stubEnv("OWNER_USERNAME", "akash");
  vi.stubEnv("OWNER_PASSWORD_HASH", passwordHash);
  vi.stubEnv("OWNER_TOTP_SECRET", "");
  store = new MemoryStore();
  setStoreForTesting(store);
  setLimitersForTesting({ login: new MemoryLimiter(5, 900_000), pair: new MemoryLimiter(10, 900_000) });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  setStoreForTesting(undefined);
  setLimitersForTesting(undefined);
});

type Init = { method?: string; body?: unknown; cookie?: string; origin?: string | null; auth?: string; ip?: string };

function req(path: string, init: Init = {}): NextRequest {
  const headers: Record<string, string> = { "x-forwarded-for": init.ip ?? "10.0.0.1" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.cookie) headers.cookie = init.cookie;
  if (init.origin !== null) headers.origin = init.origin ?? BASE;
  if (init.auth) headers.authorization = `Bearer ${init.auth}`;
  return new NextRequest(`${BASE}${path}`, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

async function signIn(): Promise<string> {
  const res = await login(req("/api/auth/login", { body: { username: "akash", password: PASSWORD } }));
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie") ?? "";
  expect(setCookie).toMatch(/HttpOnly/i);
  expect(setCookie).toMatch(/SameSite=lax/i);
  return setCookie.split(";")[0]!;
}

async function pairAgent(cookie: string): Promise<string> {
  const codeRes = await pairCode(req("/api/devices/pair-code", { method: "POST", cookie }));
  const { code } = (await codeRes.json()) as { code: string };
  const res = await agentPair(req("/api/agent/pair", { body: { code: code.toLowerCase() }, origin: null }));
  expect(res.status).toBe(200);
  const body = (await res.json()) as { agentKey: string; publicKey: string; webBaseUrl: string };
  expect(body.publicKey).toBe(publicX);
  expect(body.webBaseUrl).toBe(BASE);
  return body.agentKey;
}

const beat = { url: "https://bright-fox.trycloudflare.com", version: "1.0", freeBytes: 5, totalBytes: 10, startedAt: "2026-12-05T00:00:00Z" };

describe("login", () => {
  it("signs in with the right credentials and exposes the user", async () => {
    const cookie = await signIn();
    const res = await me(req("/api/auth/me", { cookie }));
    expect(await res.json()).toEqual({ user: "akash", totp: false });
  });

  it("gives the same error for a wrong username or password", async () => {
    for (const body of [{ username: "akash", password: "nope" }, { username: "someone", password: PASSWORD }]) {
      const res = await login(req("/api/auth/login", { body }));
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "invalid_credentials" });
    }
  });

  it("refuses cross-site login posts", async () => {
    const res = await login(req("/api/auth/login", { body: { username: "akash", password: PASSWORD }, origin: "https://evil.example" }));
    expect(res.status).toBe(403);
  });

  it("limits attempts to 5 per IP per window", async () => {
    for (let i = 0; i < 5; i++) {
      await login(req("/api/auth/login", { body: { username: "akash", password: "wrong" } }));
    }
    const blocked = await login(req("/api/auth/login", { body: { username: "akash", password: PASSWORD } }));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    const otherIp = await login(req("/api/auth/login", { body: { username: "akash", password: PASSWORD }, ip: "10.0.0.2" }));
    expect(otherIp.status).toBe(200);
  });

  it("asks for a TOTP code when one is configured", async () => {
    const secret = new Secret();
    vi.stubEnv("OWNER_TOTP_SECRET", secret.base32);
    const body = { username: "akash", password: PASSWORD };
    expect(await (await login(req("/api/auth/login", { body }))).json()).toEqual({ error: "totp_required" });
    expect((await login(req("/api/auth/login", { body: { ...body, code: "000000" } }))).status).toBe(401);
    const code = new TOTP({ secret }).generate();
    expect((await login(req("/api/auth/login", { body: { ...body, code } }))).status).toBe(200);
  });

  it("sign out everywhere invalidates existing sessions", async () => {
    const first = await signIn();
    const second = await signIn();
    expect((await logoutAll(req("/api/auth/logout-all", { method: "POST", cookie: first }))).status).toBe(200);
    for (const cookie of [first, second]) {
      expect((await me(req("/api/auth/me", { cookie }))).status).toBe(401);
      expect((await token(req("/api/agent/token", { cookie }))).status).toBe(401);
    }
  });
});

describe("pairing, heartbeat and status", () => {
  it("pairs, reports online, then offline", async () => {
    const cookie = await signIn();
    const agentKey = await pairAgent(cookie);

    let s = await (await status(req("/api/status", { cookie }))).json();
    expect(s.online).toBe(false);

    expect((await heartbeat(req("/api/agent/heartbeat", { body: beat, auth: agentKey, origin: null }))).status).toBe(200);
    s = await (await status(req("/api/status", { cookie }))).json();
    expect(s).toMatchObject({ online: true, url: beat.url, version: "1.0", freeBytes: 5, totalBytes: 10 });
    expect(s.lastSeen).toEqual(expect.any(Number));

    expect((await offline(req("/api/agent/offline", { method: "POST", auth: agentKey, origin: null }))).status).toBe(200);
    s = await (await status(req("/api/status", { cookie }))).json();
    expect(s.online).toBe(false);
  });

  it("a pairing code works once", async () => {
    const cookie = await signIn();
    const codeRes = await pairCode(req("/api/devices/pair-code", { method: "POST", cookie }));
    const { code } = (await codeRes.json()) as { code: string };
    expect((await agentPair(req("/api/agent/pair", { body: { code }, origin: null }))).status).toBe(200);
    expect((await agentPair(req("/api/agent/pair", { body: { code }, origin: null }))).status).toBe(404);
  });

  it("pairing again revokes the previous agent key", async () => {
    const cookie = await signIn();
    const oldKey = await pairAgent(cookie);
    const newKey = await pairAgent(cookie);
    expect((await heartbeat(req("/api/agent/heartbeat", { body: beat, auth: oldKey, origin: null }))).status).toBe(401);
    expect((await heartbeat(req("/api/agent/heartbeat", { body: beat, auth: newKey, origin: null }))).status).toBe(200);
  });

  it("rejects heartbeats with a bad key or body", async () => {
    const agentKey = await pairAgent(await signIn());
    const bad = [
      { auth: "wrong", body: beat, want: 401 },
      { auth: agentKey, body: { ...beat, url: "http://evil.example" }, want: 400 },
      { auth: agentKey, body: { ...beat, url: "https://x.example/path" }, want: 400 },
      { auth: agentKey, body: { ...beat, freeBytes: -1 }, want: 400 },
    ];
    for (const b of bad) {
      expect((await heartbeat(req("/api/agent/heartbeat", { body: b.body, auth: b.auth, origin: null }))).status).toBe(b.want);
    }
  });

  it("status and pair codes need a session", async () => {
    expect((await status(req("/api/status"))).status).toBe(401);
    expect((await pairCode(req("/api/devices/pair-code", { method: "POST" }))).status).toBe(401);
    const cookie = await signIn();
    expect((await pairCode(req("/api/devices/pair-code", { method: "POST", cookie, origin: "https://evil.example" }))).status).toBe(403);
  });

  it("status expires when heartbeats stop", async () => {
    let now = Date.now();
    store = new MemoryStore(() => now);
    setStoreForTesting(store);
    const cookie = await signIn();
    const agentKey = await pairAgent(cookie);
    await heartbeat(req("/api/agent/heartbeat", { body: beat, auth: agentKey, origin: null }));
    now += 151_000;
    expect((await (await status(req("/api/status", { cookie }))).json()).online).toBe(false);
  });

  it("answers 503 in production without Redis", async () => {
    setStoreForTesting(null);
    expect((await status(req("/api/status", { cookie: `${SESSION_COOKIE}=x` }))).status).toBe(503);
  });
});
