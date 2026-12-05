import { NextResponse, type NextRequest } from "next/server";

import { clearSessionCookie } from "@/lib/cookies";
import { error, getSession, isSameOrigin, requireStore } from "@/lib/http";

/** Signs out every device by bumping hc:sessionVersion. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return error("forbidden", 403);
  const store = requireStore();
  if (store instanceof Response) return store;
  if (!(await getSession(request, store))) return error("unauthorized", 401);

  await store.bumpSessionVersion();
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  clearSessionCookie(res);
  return res;
}
