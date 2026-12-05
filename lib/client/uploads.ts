/** Pure helpers for the upload queue, kept separate so they can be tested. */

export type UploadStatus = "queued" | "uploading" | "paused" | "done" | "error";

export type UploadItem = {
  id: string;
  file: File;
  shareId: string;
  dir: string;
  name: string;
  status: UploadStatus;
  sent: number;
  total: number;
  /** Bytes per second, smoothed. */
  speed: number;
  error?: string;
  finalPath?: string;
};

export const CHUNK_SIZE = 8 * 1024 * 1024;
export const MAX_PARALLEL = 3;
export const RETRY_DELAYS = [0, 1000, 3000, 5000, 10000, 30000];

/**
 * Fingerprint that does not include the tunnel URL, so an interrupted upload
 * is found again after the laptop comes back with a new quick-tunnel address.
 */
export function uploadFingerprint(shareId: string, dir: string, file: Pick<File, "name" | "size" | "lastModified">): string {
  return ["homecloud-upload", shareId, dir, file.name, file.size, file.lastModified].join("|");
}

/** Points a stored upload URL at the agent's current address, keeping the upload id. */
export function rewriteUploadUrl(stored: string, baseUrl: string): string | null {
  try {
    const old = new URL(stored);
    const now = new URL(baseUrl);
    return now.origin + old.pathname;
  } catch {
    return null;
  }
}

/** The ids to start next, given how many are already running. */
export function nextToStart(items: UploadItem[], max = MAX_PARALLEL): string[] {
  const running = items.filter((i) => i.status === "uploading").length;
  return items
    .filter((i) => i.status === "queued")
    .slice(0, Math.max(0, max - running))
    .map((i) => i.id);
}

const UPLOAD_MESSAGES: Record<number, string> = {
  403: "This folder is read-only.",
  404: "The folder no longer exists.",
  413: "This file is larger than the laptop allows.",
  507: "Not enough free space on the laptop.",
  400: "That file name is not allowed.",
};

/** A user-facing message for a failed upload, from the agent's HTTP status. */
export function uploadErrorMessage(status: number | undefined): string {
  if (status && UPLOAD_MESSAGES[status]) return UPLOAD_MESSAGES[status];
  return "Upload failed. It will resume when you retry.";
}

/** 4xx answers will not change on retry, except conflicts and rate limits. */
export function shouldRetry(status: number | undefined): boolean {
  if (!status) return true;
  if (status === 409 || status === 423 || status === 429) return true;
  return status < 400 || status >= 500 && status !== 507;
}

/** Exponential smoothing so the speed readout does not jump around. */
export function smoothSpeed(previous: number, bytes: number, ms: number): number {
  if (ms <= 0) return previous;
  const instant = (bytes / ms) * 1000;
  return previous === 0 ? instant : previous * 0.7 + instant * 0.3;
}
