"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { BackIcon, MenuIcon } from "@/components/icons";
import { buttonClass } from "@/components/sheet";
import { StatusPill } from "@/components/status-pill";
import { useToast } from "@/components/toast";

/** Sticky header: back button and title on phones, room for breadcrumbs on desktop. */
export function TopBar({ title, backHref, children }: { title: string; backHref?: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-2">
        {backHref ? (
          <Link href={backHref} aria-label="Back" className={buttonClass.icon}>
            <BackIcon />
          </Link>
        ) : (
          <span className="w-2" />
        )}
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h1>
        <StatusPill />
        <AppMenu />
      </div>
      {children}
    </header>
  );
}

function AppMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  async function signOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("TopBar: sign out failed", err);
      toast("Couldn't sign out. Check your connection.");
      return;
    }
    router.replace("/login");
  }

  const item = "flex min-h-11 w-full items-center px-4 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800";
  return (
    <div ref={ref} className="relative">
      <button aria-label="Menu" aria-expanded={open} className={buttonClass.icon} onClick={() => setOpen((o) => !o)}>
        <MenuIcon />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-48 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
          <Link href="/files" className={item} onClick={() => setOpen(false)}>
            Files
          </Link>
          <Link href="/trash" className={item} onClick={() => setOpen(false)}>
            Trash
          </Link>
          <Link href="/settings" className={item} onClick={() => setOpen(false)}>
            Settings
          </Link>
          <a href="/how-it-works.html" className={item} onClick={() => setOpen(false)}>
            How it works
          </a>
          <button className={item} onClick={signOut}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
