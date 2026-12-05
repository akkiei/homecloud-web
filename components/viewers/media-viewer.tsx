"use client";

import { useEffect } from "react";

import { CloseIcon, DownloadIcon } from "@/components/icons";
import { buttonClass } from "@/components/sheet";

/**
 * Plays video and audio straight from the laptop. The agent supports HTTP
 * Range, so seeking works without downloading the whole file. Files the
 * browser can't decode (for example some MKV or HEVC videos) show its
 * built-in error; V2 adds transcoding.
 */
export function MediaViewer({ name, mime, src, downloadHref, onClose }: { name: string; mime: string; src: string; downloadHref: string | null; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isVideo = mime.startsWith("video/");
  return (
    <div role="dialog" aria-label={name} className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <header className="flex items-center gap-1 px-2 pt-[env(safe-area-inset-top)]">
        <button className={`${buttonClass.icon} hover:bg-white/10`} aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{name}</p>
        {downloadHref && (
          <a className={`${buttonClass.icon} hover:bg-white/10`} aria-label="Download" href={downloadHref}>
            <DownloadIcon />
          </a>
        )}
      </header>
      <div className="flex flex-1 items-center justify-center p-2 pb-[env(safe-area-inset-bottom)]">
        {isVideo ? (
          <video src={src} controls autoPlay playsInline className="max-h-full max-w-full" />
        ) : (
          <audio src={src} controls autoPlay className="w-full max-w-md" />
        )}
      </div>
    </div>
  );
}
