"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Wrong username, password or code.",
  too_many_attempts: "Too many attempts. Wait a few minutes and try again.",
  not_configured: "The site is not set up yet. Check the server settings.",
  network: "Can't reach the server. Check your connection.",
};
const FALLBACK = "Something went wrong. Please try again.";

/** Only same-site paths, so ?next= cannot send the user to another site. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/files";
}

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(true);
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, remember, ...(needsCode ? { code } : {}) }),
      });
      if (res.ok) {
        router.replace(next);
        return;
      }
      const { error } = (await res.json().catch(() => ({}))) as { error?: string };
      if (error === "totp_required") {
        setNeedsCode(true);
        return;
      }
      setMessage(MESSAGES[error ?? ""] ?? FALLBACK);
    } catch (err) {
      console.error("Login: request failed", err);
      setMessage(MESSAGES.network);
    } finally {
      setBusy(false);
    }
  }

  const input =
    "h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
      {!needsCode ? (
        <>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Username
            <input className={input} autoComplete="username" autoCapitalize="none" required value={username} onChange={(e) => setUsername(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Password
            <input className={input} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember me on this device
          </label>
        </>
      ) : (
        <label className="flex flex-col gap-1 text-sm font-medium">
          6-digit code from your authenticator app
          <input className={`${input} tracking-[0.4em]`} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
      )}
      {message && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {message}
        </p>
      )}
      <button type="submit" disabled={busy} className="mt-1 h-12 rounded-xl bg-zinc-900 text-base font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900">
        {busy ? "Signing in…" : needsCode ? "Verify" : "Sign in"}
      </button>
    </form>
  );
}
