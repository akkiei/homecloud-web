"use client";

import { useEffect, useRef } from "react";

import { useAgent, type ConnectionState } from "@/components/agent-provider";
import { useToast } from "@/components/toast";
import { formatBytes, formatLastSeen } from "@/lib/client/format";

const DOT: Record<ConnectionState, string> = {
  loading: "bg-zinc-400",
  online: "bg-emerald-500",
  connecting: "bg-amber-500 animate-pulse",
  offline: "bg-zinc-400",
};

export function StatusPill() {
  const { state, status } = useAgent();
  const toast = useToast();
  // Last settled state (online or offline). Loading and connecting are
  // passing states, so the first load never shows a toast.
  const settled = useRef<"online" | "offline" | null>(null);

  useEffect(() => {
    if (state !== "online" && state !== "offline") return;
    const before = settled.current;
    settled.current = state;
    if (before !== null && before !== state) {
      toast(state === "online" ? "Laptop is back online" : "Laptop went offline");
    }
  }, [state, toast]);

  let label: string;
  switch (state) {
    case "loading":
      label = "Checking…";
      break;
    case "online":
      label = status?.freeBytes != null ? `Online · ${formatBytes(status.freeBytes)} free` : "Online";
      break;
    case "connecting":
      label = "Connecting…";
      break;
    case "offline":
      label = status?.lastSeen ? `Offline · last seen ${formatLastSeen(status.lastSeen)}` : "Offline";
      break;
  }

  return (
    <span role="status" className="inline-flex min-h-8 max-w-[60vw] items-center gap-2 truncate rounded-full border border-zinc-200 px-3 text-xs font-medium dark:border-zinc-800">
      <span className={`size-2 shrink-0 rounded-full ${DOT[state]}`} />
      <span className="truncate">{label}</span>
    </span>
  );
}
