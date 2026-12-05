import { NextResponse } from "next/server";
import { z } from "zod";

import { setSessionCookie } from "@/lib/cookies";
import { clientIp, error, isSameOrigin, readJson, requireStore } from "@/lib/http";
import { checkOwnerLogin } from "@/lib/owner";
import { getLimiters } from "@/lib/ratelimit";
import { createSessionToken } from "@/lib/session";

const Login = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(1000),
  code: z.string().max(10).optional(),
  remember: z.boolean().optional(),
});

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return error("forbidden", 403);
  const store = requireStore();
  if (store instanceof Response) return store;
  const limiter = getLimiters().login;
  if (!limiter) return error("not_configured", 503);

  const ip = clientIp(request);
  const { success, reset } = await limiter.limit(ip);
  if (!success) {
    console.warn("Auth: login rate limit reached", { ip });
    const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return error("too_many_attempts", 429, { "Retry-After": String(retryAfter) });
  }

  const parsed = Login.safeParse(await readJson(request));
  if (!parsed.success) return error("bad_request", 400);
  const { username, password, code, remember = true } = parsed.data;

  const result = await checkOwnerLogin(username, password, code);
  if (result === "not_configured") return error("not_configured", 503);
  if (result === "totp_required") return error("totp_required", 401);
  if (result === "invalid") {
    // Vercel keeps these in the function logs: the site's login audit trail.
    console.warn("Auth: login failed", { ip });
    return error("invalid_credentials", 401);
  }
  console.warn("Auth: login succeeded", { ip });

  const token = await createSessionToken({ user: username, version: await store.getSessionVersion() });
  if (!token) return error("not_configured", 503);
  const res = NextResponse.json({ user: username }, { headers: { "Cache-Control": "no-store" } });
  setSessionCookie(res, token, remember);
  return res;
}
