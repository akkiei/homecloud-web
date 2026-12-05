import type { NextRequest } from "next/server";

import { issueAgentToken } from "@/lib/agent-token";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Returns a 15-minute access token for the laptop agent. Reading the session
 * cookie first keeps this handler dynamic: it is never prerendered or cached.
 */
export async function GET(request: NextRequest) {
  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }

  const token = await issueAgentToken(session.user);
  if (!token) {
    return Response.json({ error: "not_configured" }, { status: 503, headers: NO_STORE });
  }
  return Response.json(token, { headers: NO_STORE });
}
