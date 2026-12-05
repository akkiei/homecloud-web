"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { CloseIcon, DownloadIcon } from "@/components/icons";
import { buttonClass } from "@/components/sheet";

// Served from public/ by scripts/copy-pdf-worker.mjs (CSP allows 'self' workers).
pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

const ZOOMS = [0.75, 1, 1.5, 2];

/** One-column PDF reader with a page count and zoom; loaded only when opened. */
export default function PdfViewer({ name, src, downloadHref, onClose }: { name: string; src: string; downloadHref: string | null; onClose: () => void }) {
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.min(entry!.contentRect.width - 16, 1000)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-label={name} className="fixed inset-0 z-50 flex flex-col bg-zinc-200 dark:bg-zinc-950">
      <header className="flex items-center gap-1 border-b border-zinc-300 bg-white px-2 pt-[env(safe-area-inset-top)] dark:border-zinc-800 dark:bg-zinc-900">
        <button className={buttonClass.icon} aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          {pages > 0 && <p className="text-xs text-zinc-500">{pages === 1 ? "1 page" : `${pages} pages`}</p>}
        </div>
        <button className="min-h-11 px-3 text-lg" aria-label="Zoom out" disabled={zoom === ZOOMS[0]} onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)]!)}>
          −
        </button>
        <button className="min-h-11 px-3 text-lg" aria-label="Zoom in" disabled={zoom === ZOOMS.at(-1)} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)]!)}>
          +
        </button>
        {downloadHref && (
          <a className={buttonClass.icon} aria-label="Download" href={downloadHref}>
            <DownloadIcon />
          </a>
        )}
      </header>
      <div ref={box} className="flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">
        {failed ? (
          <div className="p-8 text-center text-sm">
            <p className="mb-3">This PDF can&apos;t be shown here.</p>
            {downloadHref && (
              <a className={`${buttonClass.primary} inline-flex items-center`} href={downloadHref}>
                Download instead
              </a>
            )}
          </div>
        ) : (
          <Document
            file={src}
            onLoadSuccess={({ numPages }) => setPages(numPages)}
            onLoadError={(err) => {
              console.error("PdfViewer: load failed", err);
              setFailed(true);
            }}
            loading={<p className="p-8 text-center text-sm text-zinc-500">Loading…</p>}
            className="flex flex-col items-center gap-3 py-3"
          >
            {width > 0 &&
              Array.from({ length: pages }, (_, i) => (
                <Page key={i} pageNumber={i + 1} width={width * zoom} renderTextLayer={false} renderAnnotationLayer={false} className="shadow" />
              ))}
          </Document>
        )}
      </div>
    </div>
  );
}
