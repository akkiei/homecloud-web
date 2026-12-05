import { z } from "zod";

import { isAgentRequest } from "@/lib/agent-key";
import { error, json, readJson, requireStore } from "@/lib/http";

/** Status expires this long after the last heartbeat (the agent beats every 60 s). */
const AGENT_STATUS_TTL_SECONDS = 150;

const tunnelUrl = z.string().refine((v) => {
  try {
    const u = new URL(v);
    const devLocal = process.env.NODE_ENV !== "production" && u.protocol === "http:" &&
      (u.hostname === "127.0.0.1" || u.hostname === "localhost");
    return (u.protocol === "https:" || devLocal) && u.pathname === "/" && !u.search && !u.hash && !u.username;
  } catch {
    return false;
  }
}, "must be an https origin");

const Heartbeat = z.object({
  url: tunnelUrl,
  version: z.string().max(64),
  freeBytes: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  startedAt: z.string().max(40),
});

export async function POST(request: Request) {
  const store = requireStore();
  if (store instanceof Response) return store;
  if (!(await isAgentRequest(request, store))) return error("unauthorized", 401);

  const parsed = Heartbeat.safeParse(await readJson(request));
  if (!parsed.success) return error("bad_request", 400);

  const { url, ...rest } = parsed.data;
  await store.putAgent({ url: new URL(url).origin, ...rest }, AGENT_STATUS_TTL_SECONDS, Date.now());
  return json({ ok: true });
}
