"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import * as tus from "tus-js-client";

import { useAgent } from "@/components/agent-provider";
import { useToast } from "@/components/toast";
import { shareIdOf } from "@/lib/client/paths";
import {
  CHUNK_SIZE,
  nextToStart,
  RETRY_DELAYS,
  rewriteUploadUrl,
  shouldRetry,
  smoothSpeed,
  uploadErrorMessage,
  uploadFingerprint,
  type UploadItem,
} from "@/lib/client/uploads";

type UploadContextValue = {
  items: UploadItem[];
  add: (files: FileList | File[], dir: string) => void;
  pause: (id: string) => void;
  resume: (id: string) => void;
  cancel: (id: string) => void;
  clearFinished: () => void;
};

const UploadContext = createContext<UploadContextValue | null>(null);

type Running = { upload: tus.Upload; lastAt: number; lastSent: number };

/**
 * Upload queue: 3 files at a time, 8 MB tus chunks, retries with backoff,
 * and resume after the laptop sleeps or its tunnel URL changes.
 */
export function UploadProvider({ children }: { children: ReactNode }) {
  const { client, state } = useAgent();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [items, setItems] = useState<UploadItem[]>([]);
  const running = useRef(new Map<string, Running>());

  const update = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }, []);

  const stop = useCallback((id: string) => {
    const r = running.current.get(id);
    running.current.delete(id);
    if (r) void r.upload.abort();
  }, []);

  const start = useCallback(
    async (item: UploadItem) => {
      if (!client) return;
      update(item.id, { status: "uploading", error: undefined });
      const upload = new tus.Upload(item.file, {
        endpoint: `${client.baseUrl}/api/v1/uploads/${encodeURIComponent(item.shareId)}/`,
        chunkSize: CHUNK_SIZE,
        retryDelays: RETRY_DELAYS,
        storeFingerprintForResuming: true,
        removeFingerprintOnSuccess: true,
        fingerprint: async (file) => uploadFingerprint(item.shareId, item.dir, file),
        metadata: {
          filename: item.name,
          dir: item.dir,
          modified: String(item.file.lastModified),
          filetype: item.file.type,
        },
        onBeforeRequest: async (req) => {
          req.setHeader("Authorization", `Bearer ${await client.accessToken()}`);
        },
        onShouldRetry: (err) => shouldRetry(err.originalResponse?.getStatus()),
        onProgress: (sent, total) => {
          const r = running.current.get(item.id);
          if (!r) return;
          const now = performance.now();
          const ms = now - r.lastAt;
          // At most two renders a second per file.
          if (ms < 500 && sent < total) return;
          const bytes = sent - r.lastSent;
          r.lastAt = now;
          r.lastSent = sent;
          setItems((all) => all.map((i) => (i.id === item.id ? { ...i, sent, total, speed: smoothSpeed(i.speed, bytes, ms) } : i)));
        },
        onSuccess: ({ lastResponse }) => {
          running.current.delete(item.id);
          const finalPath = lastResponse.getHeader("Upload-Final-Path") ?? undefined;
          update(item.id, { status: "done", sent: item.file.size, speed: 0, finalPath });
          void queryClient.invalidateQueries({ queryKey: ["files", item.dir] });
        },
        onError: (err) => {
          if (!running.current.has(item.id)) return; // aborted on purpose
          running.current.delete(item.id);
          const status = "originalResponse" in err ? err.originalResponse?.getStatus() : undefined;
          console.error("Uploads: upload failed", { name: item.name, status, error: err.message });
          update(item.id, { status: "error", speed: 0, error: uploadErrorMessage(status) });
        },
      });
      running.current.set(item.id, { upload, lastAt: performance.now(), lastSent: item.sent });

      try {
        const previous = await upload.findPreviousUploads();
        const last = previous[0];
        if (last?.uploadUrl) {
          const url = rewriteUploadUrl(last.uploadUrl, client.baseUrl);
          if (url) upload.resumeFromPreviousUpload({ ...last, uploadUrl: url });
        }
      } catch (err) {
        console.warn("Uploads: could not look up a previous upload", err);
      }
      if (running.current.get(item.id)?.upload === upload) upload.start();
    },
    [client, queryClient, update],
  );

  // Start queued uploads while the laptop is online. Starting is scheduled
  // outside the effect because it updates the queue it reads.
  useEffect(() => {
    if (state !== "online" || !client) return;
    const toStart = nextToStart(items)
      .map((id) => items.find((i) => i.id === id))
      .filter((i): i is UploadItem => i !== undefined);
    if (toStart.length === 0) return;
    const t = setTimeout(() => toStart.forEach((item) => void start(item)), 0);
    return () => clearTimeout(t);
  }, [items, state, client, start]);

  // When this connection ends (laptop offline or a new tunnel URL), stop the
  // running uploads and queue them again; they resume from the last
  // confirmed chunk once the laptop is back.
  useEffect(() => {
    if (state !== "online" || !client) return;
    const active = running.current;
    return () => {
      const ids = [...active.keys()];
      if (ids.length === 0) return;
      ids.forEach(stop);
      setItems((all) => all.map((i) => (ids.includes(i.id) ? { ...i, status: "queued", speed: 0 } : i)));
    };
  }, [client, state, stop]);

  // Keep the phone screen on while uploading: a locked screen pauses the tab.
  const uploading = items.some((i) => i.status === "uploading");
  const active = uploading || items.some((i) => i.status === "queued");
  useEffect(() => {
    if (!uploading || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) void lock.release();
      } catch (err) {
        console.warn("Uploads: wake lock unavailable", err);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [uploading]);

  // Announce when a batch finishes.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !active && items.length > 0) {
      const failed = items.filter((i) => i.status === "error").length;
      toast(failed ? `Uploads finished, ${failed} failed` : "Uploads complete");
    }
    wasBusy.current = active;
  }, [active, items, toast]);

  const add = useCallback((files: FileList | File[], dir: string) => {
    const shareId = shareIdOf(dir);
    if (!shareId) return;
    const next: UploadItem[] = Array.from(files).map((file) => ({
      id: crypto.randomUUID(),
      file,
      shareId,
      dir,
      name: file.name,
      status: "queued",
      sent: 0,
      total: file.size,
      speed: 0,
    }));
    setItems((all) => [...all, ...next]);
  }, []);

  const value: UploadContextValue = {
    items,
    add,
    pause: (id) => {
      stop(id);
      update(id, { status: "paused", speed: 0 });
    },
    resume: (id) => update(id, { status: "queued", error: undefined }),
    cancel: (id) => {
      const r = running.current.get(id);
      running.current.delete(id);
      // terminate() also deletes the partial upload on the laptop.
      if (r) void r.upload.abort(true);
      setItems((all) => all.filter((i) => i.id !== id));
    },
    clearFinished: () => setItems((all) => all.filter((i) => i.status !== "done")),
  };
  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

export function useUploads() {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error("useUploads must be used inside UploadProvider");
  return ctx;
}
