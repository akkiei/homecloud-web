"use client";

import { useState } from "react";

import { ChevronIcon, CloseIcon, RefreshIcon } from "@/components/icons";
import { buttonClass } from "@/components/sheet";
import { useUploads } from "@/components/uploads/upload-provider";
import { formatBytes } from "@/lib/client/format";
import type { UploadItem } from "@/lib/client/uploads";

function statusText(i: UploadItem): string {
  switch (i.status) {
    case "queued":
      return i.sent > 0 ? "Waiting to resume" : "Waiting";
    case "uploading":
      return `${formatBytes(i.sent)} of ${formatBytes(i.total)}${i.speed ? ` · ${formatBytes(i.speed)}/s` : ""}`;
    case "paused":
      return `Paused · ${formatBytes(i.sent)} of ${formatBytes(i.total)}`;
    case "done":
      return i.finalPath && !i.finalPath.endsWith(`/${i.name}`) ? `Saved as ${i.finalPath.split("/").pop()}` : "Done";
    case "error":
      return i.error ?? "Failed";
  }
}

/** Bottom sheet on phones, bottom-right panel on desktop. */
export function UploadPanel() {
  const { items, pause, resume, cancel, clearFinished } = useUploads();
  const [collapsed, setCollapsed] = useState(false);
  if (items.length === 0) return null;

  const done = items.filter((i) => i.status === "done").length;
  const active = items.some((i) => i.status === "uploading" || i.status === "queued");
  const total = items.reduce((n, i) => n + i.total, 0);
  const sent = items.reduce((n, i) => n + (i.status === "done" ? i.total : i.sent), 0);

  return (
    <section
      aria-label="Uploads"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96 sm:rounded-2xl sm:border dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-center gap-2 px-3 py-2">
        <button className={buttonClass.icon} aria-label={collapsed ? "Expand uploads" : "Collapse uploads"} onClick={() => setCollapsed((c) => !c)}>
          <ChevronIcon className={collapsed ? "-rotate-90" : "rotate-90"} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {active ? `Uploading ${done} of ${items.length}` : `${done} of ${items.length} uploaded`}
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div className="h-full bg-sky-600 transition-[width]" style={{ width: `${total ? (sent / total) * 100 : 0}%` }} />
          </div>
        </div>
        {!active && (
          <button className={buttonClass.icon} aria-label="Close uploads" onClick={clearFinished}>
            <CloseIcon />
          </button>
        )}
      </div>
      {!collapsed && (
        <>
          {active && <p className="px-4 pb-1 text-xs text-amber-700 dark:text-amber-400">Keep this screen open until uploads finish.</p>}
          <ul className="max-h-[40dvh] overflow-y-auto px-2 pb-2">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{i.name}</p>
                  <p className={`truncate text-xs ${i.status === "error" ? "text-red-600" : "text-zinc-500"}`}>{statusText(i)}</p>
                  {(i.status === "uploading" || i.status === "paused") && (
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div className="h-full bg-sky-600" style={{ width: `${i.total ? (i.sent / i.total) * 100 : 0}%` }} />
                    </div>
                  )}
                </div>
                {i.status === "uploading" && (
                  <button className="min-h-11 px-2 text-xs font-medium" onClick={() => pause(i.id)}>
                    Pause
                  </button>
                )}
                {(i.status === "paused" || i.status === "error") && (
                  <button className={buttonClass.icon} aria-label={`${i.status === "error" ? "Retry" : "Resume"} ${i.name}`} onClick={() => resume(i.id)}>
                    <RefreshIcon size={18} />
                  </button>
                )}
                {i.status !== "done" && (
                  <button className={buttonClass.icon} aria-label={`Cancel ${i.name}`} onClick={() => cancel(i.id)}>
                    <CloseIcon size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
