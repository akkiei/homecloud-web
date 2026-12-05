"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useAgent } from "@/components/agent-provider";
import { ConfirmSheet } from "@/components/files/sheets";
import { FolderIcon, MimeIcon, RestoreIcon, TrashIcon } from "@/components/icons";
import { buttonClass } from "@/components/sheet";
import { useToast } from "@/components/toast";
import { TopBar } from "@/components/top-bar";
import { errorMessage } from "@/lib/client/agent";
import { formatBytes, formatDate } from "@/lib/client/format";
import type { TrashItem } from "@/lib/client/types";

export function TrashView() {
  const { client, state } = useAgent();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<{ ids: string[]; label: string } | null>(null);

  const trash = useQuery({ queryKey: ["trash"], queryFn: () => client!.listTrash(), enabled: client !== null });
  const items = trash.data?.items ?? [];

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast(done);
    } catch (err) {
      console.error("Trash: action failed", err);
      toast(errorMessage(err));
    } finally {
      setConfirm(null);
      await queryClient.invalidateQueries({ queryKey: ["trash"] });
      await queryClient.invalidateQueries({ queryKey: ["files"] });
    }
  }

  const groups = new Map<string, TrashItem[]>();
  for (const it of items) groups.set(it.shareName, [...(groups.get(it.shareName) ?? []), it]);

  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <TopBar title="Trash" backHref="/files" />
      <main className="mx-auto max-w-3xl px-3 pt-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm text-zinc-500">Items are deleted for good 30 days after they were moved here.</p>
          {items.length > 0 && (
            <button className={`${buttonClass.secondary} h-10 shrink-0 text-sm`} disabled={state !== "online"} onClick={() => setConfirm({ ids: [], label: "Empty trash?" })}>
              Empty trash
            </button>
          )}
        </div>
        {state !== "online" && state !== "loading" && <p className="mb-3 rounded-xl bg-zinc-100 p-4 text-sm dark:bg-zinc-900">Trash is available when your laptop is online.</p>}
        {trash.isLoading && <p className="p-6 text-center text-sm text-zinc-500">Loading…</p>}
        {trash.data && items.length === 0 && <p className="p-10 text-center text-sm text-zinc-500">Trash is empty.</p>}
        {[...groups].map(([shareName, list]) => (
          <section key={shareName} className="mb-4">
            <h2 className="mb-1 px-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">{shareName}</h2>
            <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {list.map((it) => {
                return (
                  <li key={it.id} className="flex items-center gap-3 px-3 py-2">
                    {it.kind === "folder" ? (
                      <FolderIcon size={24} className="shrink-0 text-zinc-500" />
                    ) : (
                      <MimeIcon mime={undefined} size={24} className="shrink-0 text-zinc-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{it.name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {it.originalPath} · deleted {formatDate(it.deletedAt)}
                        {it.kind === "file" ? ` · ${formatBytes(it.size)}` : ""}
                      </p>
                    </div>
                    <button className={buttonClass.icon} aria-label={`Restore ${it.name}`} disabled={state !== "online"} onClick={() => void run(() => client!.restore([it.id]), "Restored")}>
                      <RestoreIcon />
                    </button>
                    <button className={buttonClass.icon} aria-label={`Delete ${it.name} forever`} disabled={state !== "online"} onClick={() => setConfirm({ ids: [it.id], label: `Delete "${it.name}" forever?` })}>
                      <TrashIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
      <ConfirmSheet
        open={confirm !== null}
        title={confirm?.label ?? ""}
        body="This can't be undone."
        confirmLabel="Delete forever"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={() => run(() => client!.emptyTrash(confirm?.ids ?? []), "Deleted")}
      />
    </div>
  );
}
