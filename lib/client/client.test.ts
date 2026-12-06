import { describe, expect, it, vi } from "vitest";

import { AgentClient, AgentError, errorMessage } from "@/lib/client/agent";
import { formatBytes, formatLastSeen } from "@/lib/client/format";
import { agentPathFromSegments, baseName, filesHref, joinPath, nameProblem, parentPath, shareIdOf } from "@/lib/client/paths";

describe("paths", () => {
  it("maps URL segments to agent paths and back", () => {
    expect(agentPathFromSegments(undefined)).toBe("/");
    expect(agentPathFromSegments(["photos", "Goa%20Trip", "%E5%86%99"])).toBe("/photos/Goa Trip/写");
    expect(filesHref("/photos/Goa Trip/a#b?")).toBe("/files/photos/Goa%20Trip/a%23b%3F");
    expect(filesHref("/")).toBe("/files");
  });

  it("navigates paths", () => {
    expect(joinPath("/", "photos")).toBe("/photos");
    expect(joinPath("/photos", "a.jpg")).toBe("/photos/a.jpg");
    expect(parentPath("/photos/2026")).toBe("/photos");
    expect(parentPath("/photos")).toBe("/");
    expect(baseName("/photos/2026/a.jpg")).toBe("a.jpg");
    expect(shareIdOf("/photos/2026")).toBe("photos");
    expect(shareIdOf("/")).toBeNull();
  });

  it("explains names the agent would refuse", () => {
    for (const bad of ["", "a/b", "a:b", "name.", "name ", "CON", "com1.txt", ".homecloud", ".."]) {
      expect(nameProblem(bad), bad).not.toBeNull();
    }
    for (const good of ["Holiday 2026", "IMG_001 (1).jpg", ".env", "console.log"]) {
      expect(nameProblem(good), good).toBeNull();
    }
  });
});

describe("format", () => {
  it("formats sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1500)).toBe("1.5 KB");
    expect(formatBytes(412_000_000_000)).toBe("412 GB");
  });

  it("formats last seen relative to today", () => {
    const now = new Date(2026, 11, 5, 15, 0).getTime();
    expect(formatLastSeen(new Date(2026, 11, 5, 14, 14).getTime(), now)).toMatch(/^today /);
    expect(formatLastSeen(new Date(2026, 11, 4, 9, 5).getTime(), now)).toMatch(/^yesterday /);
    expect(formatLastSeen(new Date(2026, 10, 30, 9, 5).getTime(), now)).not.toMatch(/today|yesterday/);
  });
});

function tokenResponse(token: string, inMs: number, now: number) {
  return new Response(JSON.stringify({ token, expiresAt: new Date(now + inMs).toISOString() }), { status: 200 });
}

describe("AgentClient", () => {
  it("caches the token and refreshes it a minute before expiry", async () => {
    let now = 1_000_000;
    let issued = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/agent/token") return tokenResponse(`t${++issued}`, 15 * 60_000, now);
      return new Response(JSON.stringify({ shares: [] }), { status: 200 });
    });
    const c = new AgentClient("https://x.trycloudflare.com", fetchMock as typeof fetch, () => now);

    await c.shares();
    await c.shares();
    expect(issued).toBe(1);
    now += 14 * 60_000 + 1;
    await c.shares();
    expect(issued).toBe(2);
    const lastCall = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    const auth = lastCall[1].headers as Record<string, string>;
    expect(auth.Authorization).toBe("Bearer t2");
  });

  it("retries once with a fresh token after a 401", async () => {
    let issued = 0;
    let agentCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/agent/token") return tokenResponse(`t${++issued}`, 15 * 60_000, Date.now());
      agentCalls++;
      return agentCalls === 1 ? new Response("{}", { status: 401 }) : new Response(JSON.stringify({ shares: [] }));
    });
    await new AgentClient("https://x", fetchMock as typeof fetch).shares();
    expect(issued).toBe(2);
    expect(agentCalls).toBe(2);
  });

  it("turns agent errors and network failures into AgentError codes", async () => {
    const agentErr = vi.fn(async (input: RequestInfo | URL) =>
      String(input) === "/api/agent/token"
        ? tokenResponse("t", 900_000, Date.now())
        : new Response(JSON.stringify({ error: "share_read_only" }), { status: 403 }),
    );
    await expect(new AgentClient("https://x", agentErr as typeof fetch).mkdir("/docs/x")).rejects.toMatchObject({ code: "share_read_only" });

    const down = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/agent/token") return tokenResponse("t", 900_000, Date.now());
      throw new TypeError("Failed to fetch");
    });
    const err = await new AgentClient("https://x", down as typeof fetch).shares().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AgentError);
    expect(errorMessage(err)).toMatch(/reach your laptop/);
  });

  it("reports a signed-out session", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 401 }));
    await expect(new AgentClient("https://x", fetchMock as typeof fetch).shares()).rejects.toMatchObject({ code: "signed_out" });
  });
});

describe("upload helpers", async () => {
  const { nextToStart, rewriteUploadUrl, shouldRetry, uploadErrorMessage, uploadFingerprint } = await import("@/lib/client/uploads");
  const item = (id: string, status: "queued" | "uploading" | "done") =>
    ({ id, status, file: new File([], id), shareId: "photos", dir: "/photos", name: id, sent: 0, total: 0, speed: 0 }) as const;

  it("keeps at most three uploads running", () => {
    const items = [item("a", "uploading"), item("b", "queued"), item("c", "queued"), item("d", "queued"), item("e", "done")];
    expect(nextToStart([...items])).toEqual(["b", "c"]);
    expect(nextToStart([item("a", "uploading"), item("b", "uploading"), item("c", "uploading"), item("d", "queued")])).toEqual([]);
  });

  it("moves a stored upload to the new tunnel address", () => {
    expect(rewriteUploadUrl("https://old-name.trycloudflare.com/api/v1/uploads/photos/abc123", "https://new-name.trycloudflare.com")).toBe(
      "https://new-name.trycloudflare.com/api/v1/uploads/photos/abc123",
    );
    expect(rewriteUploadUrl("not a url", "https://x")).toBeNull();
  });

  it("fingerprints without the tunnel URL", () => {
    const f = { name: "a.jpg", size: 10, lastModified: 5 };
    expect(uploadFingerprint("photos", "/photos/2026", f)).toBe(uploadFingerprint("photos", "/photos/2026", { ...f }));
    expect(uploadFingerprint("photos", "/photos/2026", f)).not.toBe(uploadFingerprint("photos", "/photos", f));
  });

  it("retries only errors that can change", () => {
    expect(shouldRetry(undefined)).toBe(true);
    expect(shouldRetry(503)).toBe(true);
    expect(shouldRetry(423)).toBe(true);
    for (const s of [400, 403, 404, 413, 507]) expect(shouldRetry(s), String(s)).toBe(false);
    expect(uploadErrorMessage(507)).toMatch(/free space/);
  });
});

describe("redisConfigured", async () => {
  const { redisConfigured } = await import("@/lib/store");
  it("accepts Upstash or Vercel KV variable names", () => {
    const keys = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"];
    for (const k of keys) vi.stubEnv(k, "");
    expect(redisConfigured()).toBe(false);
    vi.stubEnv("KV_REST_API_URL", "https://x.upstash.io");
    vi.stubEnv("KV_REST_API_TOKEN", "t");
    expect(redisConfigured()).toBe(true);
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://x.upstash.io");
    expect(redisConfigured()).toBe(true);
    vi.unstubAllEnvs();
  });
});
