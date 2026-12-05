/** Shapes returned by the laptop agent's /api/v1 routes. */

export type EntryKind = "share" | "folder" | "file";

export type Entry = {
  name: string;
  path: string;
  kind: EntryKind;
  size: number;
  modified: string;
  mime?: string;
  downloadUrl?: string;
  previewUrl?: string;
  thumbUrl?: string;
};

export type ShareInfo = {
  id: string;
  name: string;
  readOnly: boolean;
  available: boolean;
  freeBytes: number;
  totalBytes: number;
};

export type Listing = {
  path: string;
  share?: ShareInfo;
  entries: Entry[];
  nextCursor?: string;
};

export type TrashItem = {
  id: string;
  shareId: string;
  shareName: string;
  originalPath: string;
  name: string;
  kind: "file" | "folder";
  size: number;
  deletedAt: string;
  expiresAt: string;
};

export type SearchResult = { entries: Entry[]; truncated: boolean };

export type Status = {
  online: boolean;
  url: string | null;
  lastSeen: number | null;
  version: string | null;
  freeBytes: number | null;
  totalBytes: number | null;
};
