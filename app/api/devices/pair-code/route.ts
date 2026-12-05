import { randomInt } from "node:crypto";

import type { NextRequest } from "next/server";

import { error, getSession, isSameOrigin, json, requireStore } from "@/lib/http";
import { PAIR_CODE_ALPHABET, PAIR_CODE_LENGTH } from "@/lib/pairing";

const PAIR_CODE_TTL_SECONDS = 600;

/** Creates a one-time code that the laptop agent swaps for its keys. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return error("forbidden", 403);
  const store = requireStore();
  if (store instanceof Response) return store;
  if (!(await getSession(request, store))) return error("unauthorized", 401);

  let code = "";
  for (let i = 0; i < PAIR_CODE_LENGTH; i++) code += PAIR_CODE_ALPHABET[randomInt(PAIR_CODE_ALPHABET.length)];
  await store.createPairCode(code, PAIR_CODE_TTL_SECONDS);
  return json({ code, expiresAt: new Date(Date.now() + PAIR_CODE_TTL_SECONDS * 1000).toISOString() });
}
