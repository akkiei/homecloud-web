import type { NextRequest } from "next/server";

import { error, getSession, json, requireStore } from "@/lib/http";
import { totpEnabled } from "@/lib/owner";

export async function GET(request: NextRequest) {
  const store = requireStore();
  if (store instanceof Response) return store;
  const session = await getSession(request, store);
  if (!session) return error("unauthorized", 401);
  return json({ user: session.user, totp: totpEnabled() });
}
