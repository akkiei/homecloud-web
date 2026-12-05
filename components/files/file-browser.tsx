"use client";

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";

import dynamic from "next/dynamic";

import { useAgent } from "@/components/agent-provider";
import { EntryGrid, EntryList, type EntryHandlers } from "@/components/files/entry-views";
import { ConfirmSheet, DetailsSheet, joinTarget, MoveSheet, NameSheet } from "@/components/files/sheets";
import { CameraIcon, CloseIcon, DownloadIcon, FolderIcon, GridIcon, ImageIcon, ListIcon, MoveIcon, PlusIcon, RefreshIcon, RenameIcon, SearchIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { buttonClass, inputClass, Sheet } from "@/components/sheet";
import { useUploads } from "@/components/uploads/upload-provider";
import { MediaViewer } from "@/components/viewers/media-viewer";
import { PhotoViewer } from "@/components/viewers/photo-viewer";
import { useToast } from "@/components/toast";
import { TopBar } from "@/components/top-bar";
import { errorMessage } from "@/lib/client/agent";
import { agentPathFromSegments, baseName, filesHref, joinPath, parentPath, splitPath } from "@/lib/client/paths";
import { SORT_DIRS, SORT_KEYS, sortEntries, usePref, VIEW_MODES, type SortKey } from "@/lib/client/prefs";
import type { Entry, Listing } from "@/lib/client/types";

// pdf.js is large; load it only when a PDF is opened.
const PdfViewer = dynamic(() => import("@/components/viewers/pdf-viewer"), { ssr: false });

type Viewer = { kind: "photo"; index: number } | { kind: "pdf"; entry: Entry } | { kind: "media"; entry: Entry } | null;

type Dialog = { kind: "add" } | { kind: "mkdir" } | { kind: "rename"; entry: Entry } | { kind: "move"; paths: string[] } | { kind: "delete"; paths: string[] } | null;

export function FileBrowser() {
  const params = useParams<{ path?: string[] }>();
  const path = agentPathFromSegments(params.path);
  // Keyed by path so selection, search and dialogs start fresh in each folder.
  return <FolderView key={path} path={path} />;
}

function FolderView({ path }: { path: string }) {
  const isTop = path === "/";
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { client, state } = useAgent();
  const online = state === "online";

  const [view, setView] = usePref("view", "grid", VIEW_MODES);
  const [sortKey, setSortKey] = usePref("sortKey", "name", SORT_KEYS);
  const [sortDir, setSortDir] = usePref("sortDir", "asc", SORT_DIRS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [details, setDetails] = useState<Entry | null>(null);
  const [viewer, setViewer] = useState<Viewer>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState(false);
  const uploads = useUploads();
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const listing = useInfiniteQuery({
    queryKey: ["files", path],
    queryFn: ({ pageParam }) => client!.list(path, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: Listing) => last.nextCursor,
    enabled: client !== null,
  });

  const search = useQuery({
    queryKey: ["search", path, query],
    queryFn: () => client!.search(path, query),
    enabled: client !== null && query !== "",
  });

  const first = listing.data?.pages[0];
  const share = first?.share;
  const readOnly = isTop || share?.readOnly === true;
  const canWrite = online && !readOnly;

  const entries = useMemo(() => {
    const raw = query ? (search.data?.entries ?? []) : (listing.data?.pages.flatMap((p) => p.entries) ?? []);
    return sortEntries(raw, sortKey, sortDir);
  }, [query, search.data, listing.data, sortKey, sortDir]);

  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: ["files"] }), [queryClient]);

  const selectAll = useCallback(() => setSelected(new Set(entries.filter((e) => e.kind !== "share").map((e) => e.path))), [entries]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, dialog[open]");
      if (typing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && !isTop) {
        e.preventDefault();
        selectAll();
      }
      if (e.key === "Escape") setSelected(new Set());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isTop, selectAll]);

  const handlers: EntryHandlers = {
    selecting: selected.size > 0,
    selected,
    readOnlyShares: new Set(
      isTop ? (queryClient.getQueryData<{ shares: { id: string; readOnly: boolean }[] }>(["shares"])?.shares ?? []).filter((s) => s.readOnly).map((s) => `/${s.id}`) : [],
    ),
    onOpen: (e) => {
      if (e.kind !== "file") {
        router.push(filesHref(e.path));
        return;
      }
      const mime = e.mime ?? "";
      if (client && e.thumbUrl && e.previewUrl) setViewer({ kind: "photo", index: photos.findIndex((p) => p.path === e.path) });
      else if (client && mime === "application/pdf" && e.previewUrl) setViewer({ kind: "pdf", entry: e });
      else if (client && (mime.startsWith("video/") || mime.startsWith("audio/")) && e.previewUrl) setViewer({ kind: "media", entry: e });
      else setDetails(e);
    },
    thumbUrl: (e) => (client && e.thumbUrl ? client.url(e.thumbUrl) : null),
    onToggle: (e, range) => {
      setSelected((prev) => {
        const next = new Set(prev);
        if (range && anchor) {
          const order = entries.map((x) => x.path);
          const [a, b] = [order.indexOf(anchor), order.indexOf(e.path)].sort((x, y) => x - y);
          if (a >= 0) order.slice(a, b + 1).forEach((p) => next.add(p));
        } else if (next.has(e.path)) next.delete(e.path);
        else next.add(e.path);
        return next;
      });
      setAnchor(e.path);
    },
  };

  // Shares list read-only status for the lock badge on the top level.
  useQuery({ queryKey: ["shares"], queryFn: () => client!.shares(), enabled: client !== null && isTop });

  async function run(action: () => Promise<unknown>, success?: string) {
    try {
      await action();
      if (success) toast(success);
      setSelected(new Set());
      setDialog(null);
      await refresh();
    } catch (err) {
      console.error("Files: action failed", err);
      toast(errorMessage(err));
    }
  }

  const photos = entries.filter((e) => e.kind === "file" && e.thumbUrl && e.previewUrl);
  const selectedEntries = entries.filter((e) => selected.has(e.path));
  const singleFile = selectedEntries.length === 1 && selectedEntries[0]!.kind === "file" ? selectedEntries[0]! : null;

  async function downloadZip(paths: string[]) {
    try {
      const name = paths.length === 1 ? baseName(paths[0]!) : (share?.name ?? "HomeCloud");
      const { url } = await client!.zip(paths, name);
      window.location.assign(client!.url(url));
      setSelected(new Set());
    } catch (err) {
      console.error("Files: zip failed", err);
      toast(errorMessage(err));
    }
  }

  async function moveTo(destDir: string, paths: string[]) {
    await run(async () => {
      for (const p of paths) await client!.move(p, joinTarget(destDir, p));
    }, paths.length === 1 ? "Moved" : `Moved ${paths.length} items`);
  }

  async function trash(paths: string[]) {
    try {
      const { trashed } = await client!.trash(paths);
      setSelected(new Set());
      setDialog(null);
      await refresh();
      toast(trashed.length === 1 ? "Moved to trash" : `Moved ${trashed.length} items to trash`, {
        label: "Undo",
        run: () => void run(() => client!.restore(trashed.map((t) => t.id)), "Restored"),
      });
    } catch (err) {
      console.error("Files: trash failed", err);
      toast(errorMessage(err));
    }
  }

  const crumbs = splitPath(path);
  const title = isTop ? "HomeCloud" : crumbs.length === 1 ? (share?.name ?? crumbs[0]!) : baseName(path);
  const loading = client !== null && (query ? search.isLoading : listing.isLoading);
  const hasData = query ? search.data !== undefined : listing.data !== undefined;
  const listError = query ? search.error : listing.error;

  function onPicked(files: FileList | null) {
    if (files && files.length > 0) uploads.add(files, path);
  }

  const dropProps = canWrite
    ? {
        onDragOver: (e: DragEvent) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        },
        onDragLeave: (e: DragEvent) => {
          if (e.currentTarget === e.target) setDragging(false);
        },
        onDrop: (e: DragEvent) => {
          e.preventDefault();
          setDragging(false);
          onPicked(e.dataTransfer.files);
        },
      }
    : {};

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    setQuery(searchInput.trim());
  }

  return (
    <div className="relative min-h-dvh pb-[calc(env(safe-area-inset-bottom)+6rem)]" {...dropProps}>
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-sky-600/15 ring-4 ring-sky-600 ring-inset">
          <p className="rounded-xl bg-white px-4 py-3 text-sm font-medium shadow dark:bg-zinc-900">Drop to upload to this folder</p>
        </div>
      )}
      <input ref={photoInput} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { onPicked(e.target.files); e.target.value = ""; }} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPicked(e.target.files); e.target.value = ""; }} />
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => { onPicked(e.target.files); e.target.value = ""; }} />
      <TopBar title={title} backHref={isTop ? undefined : filesHref(parentPath(path))}>
        <div className="mx-auto flex max-w-6xl items-center gap-1 px-2 pb-2">
          <nav aria-label="Breadcrumb" className="hidden min-w-0 flex-1 items-center gap-1 overflow-hidden text-sm sm:flex">
            <Link href="/files" className="shrink-0 rounded px-1 py-1 hover:underline">
              Home
            </Link>
            {crumbs.map((c, i) => {
              const p = "/" + crumbs.slice(0, i + 1).join("/");
              return (
                <span key={p} className="flex min-w-0 items-center gap-1">
                  <span className="text-zinc-400">/</span>
                  <Link href={filesHref(p)} className="truncate rounded px-1 py-1 hover:underline">
                    {i === 0 ? (share?.name ?? c) : c}
                  </Link>
                </span>
              );
            })}
          </nav>
          <div className="flex flex-1 items-center justify-end gap-0.5 sm:flex-none">
            <button className={buttonClass.icon} aria-label="Search" onClick={() => setSearchOpen((o) => !o)} disabled={!online}>
              <SearchIcon />
            </button>
            <select
              aria-label="Sort"
              className="h-11 rounded-lg bg-transparent px-2 text-sm"
              value={`${sortKey}:${sortDir}`}
              onChange={(e) => {
                const [k, d] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
                setSortKey(k);
                setSortDir(d);
              }}
            >
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="modified:desc">Newest</option>
              <option value="modified:asc">Oldest</option>
              <option value="size:desc">Largest</option>
              <option value="size:asc">Smallest</option>
            </select>
            <button className={buttonClass.icon} aria-label={view === "grid" ? "List view" : "Grid view"} onClick={() => setView(view === "grid" ? "list" : "grid")}>
              {view === "grid" ? <ListIcon /> : <GridIcon />}
            </button>
            <button className={buttonClass.icon} aria-label="Refresh" onClick={() => void refresh()} disabled={!online}>
              <RefreshIcon />
            </button>
            {canWrite && (
              <>
                <button className={`${buttonClass.secondary} ml-1 hidden h-10 items-center gap-1 sm:inline-flex`} onClick={() => setDialog({ kind: "mkdir" })}>
                  <PlusIcon size={18} /> New folder
                </button>
                <button className={`${buttonClass.primary} ml-1 hidden h-10 items-center gap-1 sm:inline-flex`} onClick={() => fileInput.current?.click()}>
                  <UploadIcon size={18} /> Upload
                </button>
              </>
            )}
          </div>
        </div>
        {searchOpen && (
          <form onSubmit={submitSearch} className="mx-auto flex max-w-6xl gap-2 px-2 pb-2">
            <input className={inputClass} placeholder={isTop ? "Search all shared folders" : "Search this folder"} value={searchInput} autoFocus onChange={(e) => setSearchInput(e.target.value)} />
            {query && (
              <button type="button" className={buttonClass.icon} aria-label="Clear search" onClick={() => { setQuery(""); setSearchInput(""); }}>
                <CloseIcon />
              </button>
            )}
          </form>
        )}
      </TopBar>

      <main className="mx-auto max-w-6xl px-2 pt-2">
        {!online && state !== "loading" && (
          <p className="mb-3 rounded-xl bg-zinc-100 p-4 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {state === "connecting" ? "Reaching your laptop…" : "Your laptop is off. Turn it on and start HomeCloud."}
          </p>
        )}
        <div className={!online && hasData ? "pointer-events-none opacity-50 grayscale" : ""}>
        {readOnly && !isTop && share && (
          <p className="mb-2 text-xs text-zinc-500">This shared folder is read-only.</p>
        )}
        {query && search.data?.truncated && <p className="mb-2 text-xs text-zinc-500">Showing the first {search.data.entries.length} matches.</p>}
        {loading && !hasData && <p className="p-6 text-center text-sm text-zinc-500">Loading…</p>}
        {listError && !hasData && <p className="p-6 text-center text-sm text-red-600">{errorMessage(listError)}</p>}
        {hasData && entries.length === 0 && (
          <p className="p-10 text-center text-sm text-zinc-500">{query ? "No matches." : isTop ? "No shared folders yet. Add one on the laptop." : "This folder is empty."}</p>
        )}
        {entries.length > 0 && (view === "grid" ? <EntryGrid entries={entries} h={handlers} /> : <EntryList entries={entries} h={handlers} />)}
        {!query && listing.hasNextPage && (
          <div className="flex justify-center p-4">
            <button className={buttonClass.secondary} onClick={() => void listing.fetchNextPage()} disabled={listing.isFetchingNextPage}>
              {listing.isFetchingNextPage ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
        </div>
      </main>

      {selected.size > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2">
            <button className={buttonClass.icon} aria-label="Clear selection" onClick={() => setSelected(new Set())}>
              <CloseIcon />
            </button>
            <span className="flex-1 text-sm font-medium">{selected.size} selected</span>
            {singleFile?.downloadUrl && client ? (
              <a className={buttonClass.icon} aria-label="Download" href={client.url(singleFile.downloadUrl)}>
                <DownloadIcon />
              </a>
            ) : (
              online &&
              !isTop && (
                <button className={buttonClass.icon} aria-label="Download as zip" onClick={() => void downloadZip([...selected])}>
                  <DownloadIcon />
                </button>
              )
            )}
            {canWrite && (
              <>
                <button className={buttonClass.icon} aria-label="Move" onClick={() => setDialog({ kind: "move", paths: [...selected] })}>
                  <MoveIcon />
                </button>
                {selectedEntries.length === 1 && (
                  <button className={buttonClass.icon} aria-label="Rename" onClick={() => setDialog({ kind: "rename", entry: selectedEntries[0]! })}>
                    <RenameIcon />
                  </button>
                )}
                <button className={buttonClass.icon} aria-label="Delete" onClick={() => setDialog({ kind: "delete", paths: [...selected] })}>
                  <TrashIcon />
                </button>
              </>
            )}
            {!isTop && (
              <button className="min-h-11 px-2 text-sm font-medium text-sky-700 dark:text-sky-400" onClick={selectAll}>
                All
              </button>
            )}
          </div>
        </div>
      ) : (
        canWrite && (
          <button
            aria-label="Add"
            onClick={() => setDialog({ kind: "add" })}
            className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 grid size-14 place-items-center rounded-full bg-zinc-900 text-white shadow-lg sm:hidden dark:bg-zinc-100 dark:text-zinc-900"
          >
            <PlusIcon size={26} />
          </button>
        )
      )}

      <Sheet open={dialog?.kind === "add"} onClose={() => setDialog(null)} title="Add to this folder">
        <div className="flex flex-col">
          <AddOption icon={<ImageIcon />} label="Upload photos and videos" onClick={() => { setDialog(null); photoInput.current?.click(); }} />
          <AddOption icon={<CameraIcon />} label="Take photo" onClick={() => { setDialog(null); cameraInput.current?.click(); }} />
          <AddOption icon={<UploadIcon />} label="Upload files" onClick={() => { setDialog(null); fileInput.current?.click(); }} />
          <AddOption icon={<FolderIcon />} label="New folder" onClick={() => setDialog({ kind: "mkdir" })} />
        </div>
      </Sheet>
      <NameSheet
        open={dialog?.kind === "mkdir"}
        title="New folder"
        initial=""
        submitLabel="Create"
        onClose={() => setDialog(null)}
        onSubmit={(name) => run(() => client!.mkdir(joinPath(path, name)), "Folder created")}
      />
      <NameSheet
        open={dialog?.kind === "rename"}
        title="Rename"
        initial={dialog?.kind === "rename" ? dialog.entry.name : ""}
        submitLabel="Rename"
        onClose={() => setDialog(null)}
        onSubmit={(name) => (dialog?.kind === "rename" ? run(() => client!.move(dialog.entry.path, joinPath(parentPath(dialog.entry.path), name)), "Renamed") : Promise.resolve())}
      />
      <MoveSheet
        open={dialog?.kind === "move"}
        startPath={path}
        moving={dialog?.kind === "move" ? dialog.paths : []}
        onClose={() => setDialog(null)}
        onMove={(dest) => (dialog?.kind === "move" ? moveTo(dest, dialog.paths) : Promise.resolve())}
      />
      <ConfirmSheet
        open={dialog?.kind === "delete"}
        title={dialog?.kind === "delete" && dialog.paths.length > 1 ? `Delete ${dialog.paths.length} items?` : "Delete?"}
        body="Deleted items go to the trash and can be restored for 30 days."
        confirmLabel="Move to trash"
        danger
        onClose={() => setDialog(null)}
        onConfirm={() => (dialog?.kind === "delete" ? trash(dialog.paths) : Promise.resolve())}
      />
      {viewer?.kind === "photo" && client && photos.length > 0 && (
        <PhotoViewer photos={photos} index={Math.max(0, viewer.index)} url={(r) => client.url(r)} onClose={() => setViewer(null)} onIndex={(i) => setViewer({ kind: "photo", index: i })} />
      )}
      {viewer?.kind === "pdf" && client && (
        <PdfViewer
          name={viewer.entry.name}
          src={client.url(viewer.entry.previewUrl!)}
          downloadHref={viewer.entry.downloadUrl ? client.url(viewer.entry.downloadUrl) : null}
          onClose={() => setViewer(null)}
        />
      )}
      {viewer?.kind === "media" && client && (
        <MediaViewer
          name={viewer.entry.name}
          mime={viewer.entry.mime ?? ""}
          src={client.url(viewer.entry.previewUrl!)}
          downloadHref={viewer.entry.downloadUrl ? client.url(viewer.entry.downloadUrl) : null}
          onClose={() => setViewer(null)}
        />
      )}
      <DetailsSheet entry={details} onClose={() => setDetails(null)} downloadHref={(e) => (client && e.downloadUrl ? client.url(e.downloadUrl) : null)} />
    </div>
  );
}

function AddOption({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className="flex min-h-14 items-center gap-4 rounded-xl px-3 text-left text-base hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}
