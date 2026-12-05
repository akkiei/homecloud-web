"use client";

import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

import { CheckIcon, FolderIcon, LockIcon, MimeIcon, ShareIcon } from "@/components/icons";
import { formatBytes, formatDate } from "@/lib/client/format";
import type { Entry } from "@/lib/client/types";

export type EntryHandlers = {
  selecting: boolean;
  selected: Set<string>;
  onOpen: (e: Entry) => void;
  /** range is true for Shift-click. */
  onToggle: (e: Entry, range: boolean) => void;
  thumbUrl?: (e: Entry) => string | null;
  readOnlyShares?: Set<string>;
};

const LONG_PRESS_MS = 450;

/**
 * Tap opens; long-press (touch) starts selection; while selecting, taps
 * toggle. On desktop the checkbox appears on hover, and Ctrl/Cmd- or
 * Shift-click selects.
 */
function usePress(entry: Entry, h: EntryHandlers) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return {
    onPointerDown: (e: PointerEvent) => {
      longPressed.current = false;
      if (e.pointerType !== "touch" || entry.kind === "share") return;
      timer.current = setTimeout(() => {
        longPressed.current = true;
        h.onToggle(entry, false);
        navigator.vibrate?.(10);
      }, LONG_PRESS_MS);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: MouseEvent) => {
      if (longPressed.current) e.preventDefault();
    },
    onClick: (e: MouseEvent) => {
      if (longPressed.current) {
        longPressed.current = false;
        return;
      }
      if (entry.kind !== "share" && (h.selecting || e.metaKey || e.ctrlKey || e.shiftKey)) {
        h.onToggle(entry, e.shiftKey);
        return;
      }
      h.onOpen(entry);
    },
  };
}

function EntryIcon({ entry, size, readOnly }: { entry: Entry; size: number; readOnly?: boolean }) {
  if (entry.kind === "share") {
    return (
      <span className="relative text-sky-600 dark:text-sky-400">
        <ShareIcon size={size} />
        {readOnly && <LockIcon size={size / 2.6} className="absolute -right-1 -bottom-1 rounded-full bg-white p-0.5 text-zinc-600 dark:bg-zinc-950 dark:text-zinc-300" />}
      </span>
    );
  }
  if (entry.kind === "folder") return <FolderIcon size={size} className="text-sky-600 dark:text-sky-400" />;
  return <MimeIcon mime={entry.mime} size={size} className="text-zinc-500" />;
}

function Check({ on, visible }: { on: boolean; visible: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-6 place-items-center rounded-full border-2 ${on ? "border-sky-600 bg-sky-600 text-white" : "border-white/90 bg-black/20 text-transparent"} ${visible ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
    >
      <CheckIcon size={14} strokeWidth={3} />
    </span>
  );
}

function Tile({ entry, h }: { entry: Entry; h: EntryHandlers }) {
  const press = usePress(entry, h);
  const on = h.selected.has(entry.path);
  const [failed, setFailed] = useState(false);
  const thumb = failed ? null : (h.thumbUrl?.(entry) ?? null);
  return (
    <button
      type="button"
      {...press}
      aria-pressed={h.selecting ? on : undefined}
      className={`group relative flex aspect-square w-full select-none flex-col overflow-hidden rounded-xl text-left [content-visibility:auto] ${on ? "ring-3 ring-sky-600" : ""}`}
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URLs on the laptop, not optimisable by Next
        <img src={thumb} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="size-full bg-zinc-100 object-cover dark:bg-zinc-900" />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-2 bg-zinc-100 p-2 dark:bg-zinc-900">
          <EntryIcon entry={entry} size={40} readOnly={h.readOnlyShares?.has(entry.path)} />
          <span className="line-clamp-2 w-full text-center text-xs break-words">{entry.name}</span>
        </span>
      )}
      {thumb && (
        <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-2 pt-4 pb-1 text-xs text-white">{entry.name}</span>
      )}
      {entry.kind !== "share" && (
        <span className="absolute top-1.5 left-1.5">
          <Check on={on} visible={h.selecting} />
        </span>
      )}
    </button>
  );
}

export function EntryGrid({ entries, h }: { entries: Entry[]; h: EntryHandlers }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 sm:gap-2 lg:grid-cols-7 xl:grid-cols-8">
      {entries.map((e) => (
        <Tile key={e.path} entry={e} h={h} />
      ))}
    </div>
  );
}

function Row({ entry, h }: { entry: Entry; h: EntryHandlers }) {
  const press = usePress(entry, h);
  const on = h.selected.has(entry.path);
  return (
    <li className="[content-visibility:auto] [contain-intrinsic-size:auto_56px]">
      <button
        type="button"
        {...press}
        aria-pressed={h.selecting ? on : undefined}
        className={`group flex min-h-14 w-full select-none items-center gap-3 rounded-lg px-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 ${on ? "bg-sky-50 dark:bg-sky-950" : ""}`}
      >
        {entry.kind !== "share" && (
          <span className="[&>span]:border-zinc-400">
            <Check on={on} visible={h.selecting} />
          </span>
        )}
        <EntryIcon entry={entry} size={26} readOnly={h.readOnlyShares?.has(entry.path)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{entry.name}</span>
          <span className="block truncate text-xs text-zinc-500">
            {[entry.kind === "file" ? formatBytes(entry.size) : null, formatDate(entry.modified)].filter(Boolean).join(" · ")}
          </span>
        </span>
      </button>
    </li>
  );
}

export function EntryList({ entries, h }: { entries: Entry[]; h: EntryHandlers }) {
  return (
    <ul className="flex flex-col">
      {entries.map((e) => (
        <Row key={e.path} entry={e} h={h} />
      ))}
    </ul>
  );
}
