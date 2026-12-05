"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { useAgent } from "@/components/agent-provider";
import { ConfirmSheet } from "@/components/files/sheets";
import { buttonClass } from "@/components/sheet";
import { useToast } from "@/components/toast";
import { TopBar } from "@/components/top-bar";
import { formatBytes } from "@/lib/client/format";
import type { ShareInfo } from "@/lib/client/types";

type PairCode = { code: string; expiresAt: string };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function subscribeSeconds(cb: () => void) {
  const t = setInterval(cb, 1000);
  return () => clearInterval(t);
}

/** Current time in whole seconds, updated every second; 0 while prerendering. */
function useNowSeconds(): number {
  return useSyncExternalStore(subscribeSeconds, () => Math.floor(Date.now() / 1000), () => 0);
}

function useCountdown(until: string | null) {
  const now = useNowSeconds();
  if (!until || now === 0) return null;
  const left = Math.max(0, Math.floor(Date.parse(until) / 1000) - now);
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

export function SettingsView() {
  const router = useRouter();
  const toast = useToast();
  const { client, status, state } = useAgent();
  const [pair, setPair] = useState<PairCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const left = useCountdown(pair?.expiresAt ?? null);
  const expired = left === "0:00";

  const shares = useQuery({ queryKey: ["shares"], queryFn: () => client!.shares(), enabled: client !== null });

  async function newCode() {
    setBusy(true);
    try {
      const res = await fetch("/api/devices/pair-code", { method: "POST" });
      if (!res.ok) throw new Error(`status ${res.status}`);
      setPair((await res.json()) as PairCode);
    } catch (err) {
      console.error("Settings: pair code failed", err);
      toast("Couldn't create a code. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function post(url: string) {
    const res = await fetch(url, { method: "POST" });
    if (!res.ok) throw new Error(`status ${res.status}`);
  }

  async function signOut(everywhere: boolean) {
    try {
      await post(everywhere ? "/api/auth/logout-all" : "/api/auth/logout");
      router.replace("/login");
    } catch (err) {
      console.error("Settings: sign out failed", err);
      toast("Couldn't sign out. Please try again.");
    }
  }

  const site = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <TopBar title="Settings" backHref="/files" />
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-3 pt-3">
        <Section title="Storage">
          {state === "online" && status?.totalBytes ? (
            <>
              <div className="h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div className="h-full bg-sky-600" style={{ width: `${Math.min(100, (1 - (status.freeBytes ?? 0) / status.totalBytes) * 100)}%` }} />
              </div>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {formatBytes(status.freeBytes ?? 0)} free of {formatBytes(status.totalBytes)} · agent {status.version}
              </p>
              {shares.data && (
                <ul className="mt-3 text-sm">
                  {shares.data.shares.map((s: ShareInfo) => (
                    <li key={s.id} className="flex justify-between gap-2 py-1">
                      <span className="truncate">
                        {s.name}
                        {s.readOnly ? " (read-only)" : ""}
                      </span>
                      <span className="shrink-0 text-zinc-500">{s.available ? `${formatBytes(s.freeBytes)} free` : "Unavailable"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-zinc-500">Storage details appear when your laptop is online.</p>
          )}
          <p className="mt-3 text-xs text-zinc-500">Shared folders are added and removed on the laptop, from the HomeCloud tray icon.</p>
        </Section>

        <Section title="Pair laptop">
          <ol className="mb-3 list-decimal pl-5 text-sm text-zinc-600 dark:text-zinc-400">
            <li>On the laptop, start HomeCloud. The setup page opens on first run; later, right-click the tray icon and choose Manage shared folders.</li>
            <li>Enter this site&apos;s address and the code below, then choose Connect.</li>
          </ol>
          {pair && !expired ? (
            <div className="mb-3 rounded-xl bg-zinc-100 p-4 text-center dark:bg-zinc-900">
              <p className="font-mono text-3xl tracking-[0.3em]">
                {pair.code.slice(0, 4)}-{pair.code.slice(4)}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {site} · expires in {left}
              </p>
            </div>
          ) : null}
          <button className={buttonClass.primary} onClick={newCode} disabled={busy}>
            {pair && !expired ? "New code" : "Show pairing code"}
          </button>
          <p className="mt-2 text-xs text-zinc-500">Pairing a laptop again replaces the previous one.</p>
        </Section>

        <Section title="Account">
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            To change your password, run <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-900">pnpm hash-password</code>, put the new hash in the site&apos;s
            OWNER_PASSWORD_HASH setting, redeploy, then sign out everywhere.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className={buttonClass.secondary} onClick={() => void signOut(false)}>
              Sign out
            </button>
            <button className={buttonClass.danger} onClick={() => setConfirmAll(true)}>
              Sign out everywhere
            </button>
          </div>
        </Section>
      </main>
      <ConfirmSheet
        open={confirmAll}
        title="Sign out everywhere?"
        body="Every phone and computer signed in to HomeCloud, including this one, is signed out."
        confirmLabel="Sign out everywhere"
        danger
        onClose={() => setConfirmAll(false)}
        onConfirm={() => signOut(true)}
      />
    </div>
  );
}
