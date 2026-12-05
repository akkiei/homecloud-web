"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { Entry } from "@/lib/client/types";

export type SortKey = "name" | "modified" | "size";
export type SortDir = "asc" | "desc";
export type ViewMode = "grid" | "list";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** A string preference kept per device in localStorage. */
export function usePref<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const read = useCallback(() => {
    try {
      const v = localStorage.getItem(`hc:${key}`) as T | null;
      return v && allowed.includes(v) ? v : fallback;
    } catch {
      return fallback;
    }
  }, [key, fallback, allowed]);
  const value = useSyncExternalStore(subscribe, read, () => fallback);
  const set = useCallback(
    (v: T) => {
      try {
        localStorage.setItem(`hc:${key}`, v);
      } catch (err) {
        console.warn("Prefs: could not save preference", { key, error: (err as Error).message });
      }
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set];
}

export const SORT_KEYS = ["name", "modified", "size"] as const;
export const SORT_DIRS = ["asc", "desc"] as const;
export const VIEW_MODES = ["grid", "list"] as const;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Folders (and shares) always come first; then the chosen key. */
export function sortEntries(entries: Entry[], key: SortKey, dir: SortDir): Entry[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...entries].sort((a, b) => {
    const af = a.kind !== "file";
    const bf = b.kind !== "file";
    if (af !== bf) return af ? -1 : 1;
    let c = 0;
    if (key === "modified") c = Date.parse(a.modified) - Date.parse(b.modified);
    else if (key === "size") c = a.size - b.size;
    if (c === 0) c = collator.compare(a.name, b.name);
    return c * sign;
  });
}
