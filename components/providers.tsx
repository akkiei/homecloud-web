"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { AgentProvider } from "@/components/agent-provider";
import { ToastProvider } from "@/components/toast";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Keep the last folder visible (greyed out) while the laptop is off.
          queries: { staleTime: 15_000, gcTime: 24 * 60 * 60_000 },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AgentProvider>{children}</AgentProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
