import type { NextRequest } from "next/server";

import { issueAgentToken } from "@/lib/agent-token";
import { error, getSession, json, requireStore } from "@/lib/http";

/**
 * Returns a 15-minute access token for the laptop agent. Reading the session
 * cookie first keeps this handler dynamic: it is never prerendered or cached.
 */
export async function GET(request: NextRequest) {
  const store = requireStore();
  if (store instanceof Response) return store;
  const session = await getSession(request, store);
  if (!session) return error("unauthorized", 401);

  const token = await issueAgentToken(session.user);
  if (!token) return error("not_configured", 503);
  return json(token);
}
