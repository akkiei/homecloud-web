import type { NextRequest } from "next/server";

import { error, getSession, json, requireStore } from "@/lib/http";

export type StatusResponse = {
  online: boolean;
  url: string | null;
  lastSeen: number | null;
  version: string | null;
  freeBytes: number | null;
  totalBytes: number | null;
};

/** Tells the signed-in UI whether the laptop is online and where to reach it. */
export async function GET(request: NextRequest) {
  const store = requireStore();
  if (store instanceof Response) return store;
  if (!(await getSession(request, store))) return error("unauthorized", 401);

  const [agent, lastSeen] = await Promise.all([store.getAgent(), store.getLastSeen()]);
  const body: StatusResponse = {
    online: agent !== null,
    url: agent?.url ?? null,
    lastSeen,
    version: agent?.version ?? null,
    freeBytes: agent?.freeBytes ?? null,
    totalBytes: agent?.totalBytes ?? null,
  };
  return json(body);
}
