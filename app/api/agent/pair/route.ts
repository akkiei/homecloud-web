import { hashAgentKey, newAgentKey } from "@/lib/agent-key";
import { agentSigningKey, appBaseUrl } from "@/lib/env";
import { clientIp, error, json, readJson, requireStore } from "@/lib/http";
import { normalizePairCode } from "@/lib/pairing";
import { getLimiters } from "@/lib/ratelimit";

/**
 * Called by the laptop agent with a one-time code. Returns a new agent key
 * (only its hash is stored) and the public key for checking access tokens.
 * Pairing again replaces the previous agent's key.
 */
export async function POST(request: Request) {
  const store = requireStore();
  if (store instanceof Response) return store;
  const limiter = getLimiters().pair;
  if (!limiter) return error("not_configured", 503);
  if (!(await limiter.limit(clientIp(request))).success) return error("too_many_attempts", 429);

  const body = await readJson(request);
  const code = typeof body?.code === "string" ? normalizePairCode(body.code) : null;
  if (!code) return error("bad_request", 400);

  const jwk = agentSigningKey();
  const webBaseUrl = appBaseUrl();
  if (!jwk?.x || !webBaseUrl) return error("not_configured", 503);

  if (!(await store.consumePairCode(code))) return error("invalid_code", 404);

  const agentKey = newAgentKey();
  await store.setAgentKeyHash(hashAgentKey(agentKey));
  await store.clearAgent(Date.now());
  return json({ agentKey, publicKey: jwk.x, webBaseUrl });
}
