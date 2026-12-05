"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { useAgent } from "@/components/agent-provider";
import { BackIcon, DownloadIcon, FolderIcon, MimeIcon } from "@/components/icons";
import { buttonClass, inputClass, Sheet } from "@/components/sheet";
import { formatBytes, formatDate } from "@/lib/client/format";
import { baseName, joinPath, nameProblem, parentPath, splitPath } from "@/lib/client/paths";
import type { Entry } from "@/lib/client/types";

/** A sheet with one text field, used for "New folder" and "Rename". */
export function NameSheet({
  open,
  title,
  initial,
  submitLabel,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  initial: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open && <NameForm label={title === "Rename" ? "New name" : "Folder name"} initial={initial} submitLabel={submitLabel} onSubmit={onSubmit} />}
    </Sheet>
  );
}

function NameForm({ label, initial, submitLabel, onSubmit }: { label: string; initial: string; submitLabel: string; onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const problem = name === initial ? null : nameProblem(name);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (nameProblem(name) || name === initial) return;
    setBusy(true);
    try {
      await onSubmit(name.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <input
        className={inputClass}
        aria-label={label}
        value={name}
        autoFocus
        onFocus={(e) => {
          const dot = initial.lastIndexOf(".");
          e.target.setSelectionRange(0, dot > 0 ? dot : initial.length);
        }}
        onChange={(e) => setName(e.target.value)}
        aria-invalid={problem !== null}
      />
      {problem && <p className="text-sm text-red-600 dark:text-red-400">{problem}</p>}
      <button type="submit" disabled={busy || name === initial || nameProblem(name) !== null} className={buttonClass.primary}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  danger,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{body}</p>
      <div className="flex gap-2">
        <button className={`${buttonClass.secondary} flex-1`} onClick={onClose}>
          Cancel
        </button>
        <button
          className={`${danger ? buttonClass.danger : buttonClass.primary} flex-1`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Folder picker for "Move". It starts in the current folder and stays inside
 * the current share, because moves between shares are not supported.
 */
export function MoveSheet({
  open,
  startPath,
  moving,
  onClose,
  onMove,
}: {
  open: boolean;
  startPath: string;
  moving: string[];
  onClose: () => void;
  onMove: (destDir: string) => Promise<void>;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={`Move ${moving.length === 1 ? `"${baseName(moving[0]!)}"` : `${moving.length} items`}`}>
      {open && <MovePicker startPath={startPath} moving={moving} onMove={onMove} />}
    </Sheet>
  );
}

function MovePicker({ startPath, moving, onMove }: { startPath: string; moving: string[]; onMove: (destDir: string) => Promise<void> }) {
  const { client } = useAgent();
  const [dir, setDir] = useState(startPath);
  const [busy, setBusy] = useState(false);
  const shareRoot = "/" + (splitPath(startPath)[0] ?? "");

  const listing = useQuery({
    queryKey: ["files", dir],
    queryFn: () => client!.list(dir),
    enabled: client !== null,
  });
  const folders = (listing.data?.entries ?? []).filter((e) => e.kind === "folder" && !moving.includes(e.path));
  const blocked = moving.some((m) => dir === m || dir.startsWith(m + "/")) || moving.every((m) => parentPath(m) === dir);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <button className={buttonClass.icon} aria-label="Up one folder" disabled={dir === shareRoot} onClick={() => setDir(parentPath(dir))}>
          <BackIcon />
        </button>
        <span className="truncate text-sm font-medium">{dir === shareRoot ? listing.data?.share?.name ?? "Shared folder" : baseName(dir)}</span>
      </div>
      <ul className="max-h-[45dvh] overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        {folders.length === 0 && <li className="p-4 text-sm text-zinc-500">{listing.isLoading ? "Loading…" : "No folders here."}</li>}
        {folders.map((f) => (
          <li key={f.path}>
            <button className="flex min-h-12 w-full items-center gap-3 px-3 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => setDir(f.path)}>
              <FolderIcon size={20} className="text-sky-600" />
              <span className="truncate">{f.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        className={buttonClass.primary}
        disabled={busy || blocked}
        onClick={async () => {
          setBusy(true);
          try {
            await onMove(dir);
          } finally {
            setBusy(false);
          }
        }}
      >
        Move here
      </button>
    </div>
  );
}

/** Details and download for a file the browser can't preview yet. */
export function DetailsSheet({ entry, onClose, downloadHref }: { entry: Entry | null; onClose: () => void; downloadHref: (e: Entry) => string | null }) {
  const href = entry ? downloadHref(entry) : null;
  return (
    <Sheet open={entry !== null} onClose={onClose} title={entry?.name ?? ""}>
      {entry && (
        <div className="flex flex-col items-center gap-4">
          <MimeIcon mime={entry.mime} size={56} className="text-zinc-500" />
          <dl className="grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-zinc-500">Size</dt>
            <dd>{formatBytes(entry.size)}</dd>
            <dt className="text-zinc-500">Modified</dt>
            <dd>{formatDate(entry.modified)}</dd>
            <dt className="text-zinc-500">Type</dt>
            <dd className="truncate">{entry.mime}</dd>
          </dl>
          {href ? (
            <a href={href} className={`${buttonClass.primary} inline-flex w-full items-center justify-center gap-2`}>
              <DownloadIcon /> Download
            </a>
          ) : (
            <p className="text-sm text-zinc-500">Download is available when your laptop is online.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function joinTarget(destDir: string, path: string) {
  return joinPath(destDir, baseName(path));
}
