"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { AgentClient } from "@/lib/client/agent";
import type { Status } from "@/lib/client/types";

export type ConnectionState = "loading" | "online" | "connecting" | "offline";

type AgentContextValue = {
  state: ConnectionState;
  status: Status | null;
  /** Null unless the laptop is reachable. */
  client: AgentClient | null;
};

const AgentContext = createContext<AgentContextValue>({ state: "loading", status: null, client: null });

const STATUS_POLL_MS = 20_000;
const HEALTH_RETRY_MS = 5_000;

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

/**
 * Polls /api/status while the tab is visible and checks the tunnel's own
 * health endpoint, so a fresh heartbeat with a broken tunnel shows as
 * "Connecting" rather than a false "Online".
 */
export function AgentProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const visible = usePageVisible();

  const statusQuery = useQuery({
    queryKey: ["status"],
    queryFn: async (): Promise<Status> => {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/login");
        throw new Error("signed_out");
      }
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.json()) as Status;
    },
    refetchInterval: visible ? STATUS_POLL_MS : false,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const status = statusQuery.data ?? null;
  const url = status?.online ? status.url : null;
  // A new tunnel URL gets a new client; its cached token is still valid
  // there, but fetching a fresh one costs a single request.
  const client = useMemo(() => (url ? new AgentClient(url) : null), [url]);

  const health = useQuery({
    queryKey: ["health", url],
    queryFn: () => client!.health(),
    enabled: client !== null && visible,
    refetchInterval: (q) => (q.state.data === false ? HEALTH_RETRY_MS : STATUS_POLL_MS),
    retry: false,
  });

  const state: ConnectionState = !status
    ? "loading"
    : !status.online
      ? "offline"
      : health.data === true
        ? "online"
        : "connecting";

  const value = useMemo(
    () => ({ state, status, client: state === "online" ? client : null }),
    [state, status, client],
  );
  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgent() {
  return useContext(AgentContext);
}
