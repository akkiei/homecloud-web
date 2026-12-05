import type { Entry, Listing, SearchResult, ShareInfo, TrashItem } from "@/lib/client/types";

/** An error from the agent or the token endpoint, with a fixed code. */
export class AgentError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = "AgentError";
  }
}

const MESSAGES: Record<string, string> = {
  share_read_only: "This folder is read-only.",
  already_exists: "Something with that name is already there.",
  not_found: "That item no longer exists.",
  invalid_path: "That name or path is not allowed.",
  reserved_name: "That name is reserved.",
  cross_share_move: "Items can only be moved within the same shared folder.",
  move_into_itself: "A folder can't be moved into itself.",
  share_root: "A shared folder itself can't be changed here.",
  share_unavailable: "That shared folder is not available on the laptop right now.",
  not_a_folder: "That is not a folder.",
  not_a_file: "That is not a file.",
  offline: "Your laptop is offline.",
  network: "Can't reach your laptop. Check your connection.",
  signed_out: "You were signed out.",
};

export function errorMessage(err: unknown): string {
  if (err instanceof AgentError) return MESSAGES[err.code] ?? "Something went wrong. Please try again.";
  return "Something went wrong. Please try again.";
}

type Token = { value: string; expiresAt: number };

/** Refresh this long before expiry so a request never carries a dying token. */
const REFRESH_MARGIN_MS = 60_000;

/**
 * Talks to the laptop agent through its tunnel URL. Access tokens come from
 * the site and are cached until shortly before they expire.
 */
export class AgentClient {
  private token: Token | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
    private readonly now: () => number = Date.now,
  ) {}

  /** Absolute URL for a path the agent returned, such as a signed downloadUrl. */
  url(relative: string): string {
    return this.baseUrl + relative;
  }

  async accessToken(force = false): Promise<string> {
    if (!force && this.token && this.token.expiresAt - this.now() > REFRESH_MARGIN_MS) return this.token.value;
    this.pending ??= this.fetchToken().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async fetchToken(): Promise<string> {
    const res = await this.fetchImpl("/api/agent/token", { cache: "no-store" });
    if (res.status === 401) throw new AgentError("signed_out", 401);
    if (!res.ok) throw new AgentError("token_unavailable", res.status);
    const body = (await res.json()) as { token: string; expiresAt: string };
    this.token = { value: body.token, expiresAt: Date.parse(body.expiresAt) };
    return body.token;
  }

  async request<T>(path: string, init: { method?: string; query?: Record<string, string>; body?: unknown } = {}): Promise<T> {
    const qs = init.query ? "?" + new URLSearchParams(init.query).toString() : "";
    const send = async (token: string) =>
      this.fetchImpl(`${this.baseUrl}/api/v1${path}${qs}`, {
        method: init.method ?? "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        cache: "no-store",
      });

    let res: Response;
    try {
      res = await send(await this.accessToken());
      if (res.status === 401) res = await send(await this.accessToken(true));
    } catch (err) {
      if (err instanceof AgentError) throw err;
      throw new AgentError("network", 0);
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new AgentError(body.error ?? "unknown", res.status);
    }
    return (await res.json()) as T;
  }

  list(path: string, cursor?: string) {
    return this.request<Listing>("/files", { query: { path, ...(cursor ? { cursor } : {}) } });
  }

  shares() {
    return this.request<{ shares: ShareInfo[] }>("/shares");
  }

  search(path: string, q: string) {
    return this.request<SearchResult>("/search", { query: { path, q } });
  }

  mkdir(path: string) {
    return this.request<Entry>("/folders", { method: "POST", body: { path } });
  }

  move(from: string, to: string) {
    return this.request<Entry>("/files/move", { method: "POST", body: { from, to } });
  }

  trash(paths: string[]) {
    return this.request<{ trashed: TrashItem[] }>("/files/trash", { method: "POST", body: { paths } });
  }

  listTrash() {
    return this.request<{ items: TrashItem[] }>("/trash");
  }

  restore(ids: string[]) {
    return this.request<{ restored: Entry[] }>("/trash/restore", { method: "POST", body: { ids } });
  }

  emptyTrash(ids: string[] = []) {
    return this.request<{ deleted: number }>("/trash/empty", { method: "POST", body: { ids } });
  }

  /** Returns a signed link that downloads the selection as one zip file. */
  zip(paths: string[], name: string) {
    return this.request<{ url: string }>("/zip/sign", { method: "POST", body: { paths, name } });
  }

  async health(timeoutMs = 5000): Promise<boolean> {
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/api/v1/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
