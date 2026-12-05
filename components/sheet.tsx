"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { CloseIcon } from "@/components/icons";

/**
 * A bottom sheet on phones and a centred panel on wider screens, built on
 * <dialog> so focus trapping and Esc come from the browser.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl bg-white p-0 text-zinc-900 backdrop:bg-black/40 sm:m-auto sm:max-w-md sm:rounded-2xl dark:bg-zinc-900 dark:text-zinc-100"
    >
      {open && (
        <div className="flex max-h-[85dvh] flex-col pb-[env(safe-area-inset-bottom)]">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <h2 className="truncate text-base font-semibold">{title}</h2>
            <button aria-label="Close" onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <CloseIcon />
            </button>
          </div>
          <div className="overflow-y-auto p-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export const buttonClass = {
  primary: "h-12 rounded-xl bg-zinc-900 px-5 text-base font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900",
  secondary: "h-12 rounded-xl border border-zinc-300 px-5 text-base font-medium disabled:opacity-50 dark:border-zinc-700",
  danger: "h-12 rounded-xl bg-red-600 px-5 text-base font-medium text-white disabled:opacity-50",
  icon: "grid size-11 place-items-center rounded-full hover:bg-zinc-100 disabled:opacity-40 dark:hover:bg-zinc-800",
};

export const inputClass =
  "h-12 w-full rounded-xl border border-zinc-300 bg-white px-4 text-base outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:focus:border-zinc-100";
