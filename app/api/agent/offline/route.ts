import { isAgentRequest } from "@/lib/agent-key";
import { error, json, requireStore } from "@/lib/http";

/** Called by the agent on quit, sleep or pause so the site shows Offline at once. */
export async function POST(request: Request) {
  const store = requireStore();
  if (store instanceof Response) return store;
  if (!(await isAgentRequest(request, store))) return error("unauthorized", 401);

  await store.clearAgent(Date.now());
  return json({ ok: true });
}
