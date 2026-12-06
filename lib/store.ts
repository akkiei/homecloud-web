import { Redis } from "@upstash/redis";

/** What the agent reports in each heartbeat. */
export type AgentStatus = {
  url: string;
  version: string;
  freeBytes: number;
  totalBytes: number;
  startedAt: string;
};

/**
 * All server state lives behind this interface: Upstash Redis in production,
 * memory in tests and in local development without Redis credentials.
 */
export interface Store {
  /** Records a heartbeat; the status disappears after ttlSeconds without one. */
  putAgent(status: AgentStatus, ttlSeconds: number, nowMs: number): Promise<void>;
  clearAgent(nowMs: number): Promise<void>;
  getAgent(): Promise<AgentStatus | null>;
  getLastSeen(): Promise<number | null>;

  getAgentKeyHash(): Promise<string | null>;
  setAgentKeyHash(hash: string): Promise<void>;

  createPairCode(code: string, ttlSeconds: number): Promise<void>;
  /** Deletes the code and reports whether it existed, so a code works once. */
  consumePairCode(code: string): Promise<boolean>;

  getSessionVersion(): Promise<number>;
  bumpSessionVersion(): Promise<number>;
}

export const KEYS = {
  agent: "hc:agent",
  lastSeen: "hc:agent:lastSeen",
  agentKeyHash: "hc:agentKeyHash",
  pair: (code: string) => `hc:pair:${code}`,
  sessionVersion: "hc:sessionVersion",
} as const;

export class UpstashStore implements Store {
  constructor(private readonly redis: Redis) {}

  async putAgent(status: AgentStatus, ttlSeconds: number, nowMs: number) {
    await this.redis
      .multi()
      .hset(KEYS.agent, { ...status })
      .expire(KEYS.agent, ttlSeconds)
      .set(KEYS.lastSeen, nowMs)
      .exec();
  }

  async clearAgent(nowMs: number) {
    await this.redis.multi().del(KEYS.agent).set(KEYS.lastSeen, nowMs).exec();
  }

  async getAgent() {
    const h = await this.redis.hgetall<Record<string, unknown>>(KEYS.agent);
    if (!h || typeof h.url !== "string") return null;
    return {
      url: h.url,
      version: String(h.version ?? ""),
      freeBytes: Number(h.freeBytes ?? 0),
      totalBytes: Number(h.totalBytes ?? 0),
      startedAt: String(h.startedAt ?? ""),
    };
  }

  async getLastSeen() {
    const v = await this.redis.get<number | string>(KEYS.lastSeen);
    return v == null ? null : Number(v);
  }

  async getAgentKeyHash() {
    return this.redis.get<string>(KEYS.agentKeyHash);
  }

  async setAgentKeyHash(hash: string) {
    await this.redis.set(KEYS.agentKeyHash, hash);
  }

  async createPairCode(code: string, ttlSeconds: number) {
    await this.redis.set(KEYS.pair(code), 1, { ex: ttlSeconds });
  }

  async consumePairCode(code: string) {
    return (await this.redis.getdel(KEYS.pair(code))) != null;
  }

  async getSessionVersion() {
    return Number((await this.redis.get<number>(KEYS.sessionVersion)) ?? 0);
  }

  async bumpSessionVersion() {
    return this.redis.incr(KEYS.sessionVersion);
  }
}

export class MemoryStore implements Store {
  private agent: { status: AgentStatus; expiresAt: number } | null = null;
  private lastSeen: number | null = null;
  private keyHash: string | null = null;
  private codes = new Map<string, number>();
  private sessionVersion = 0;

  constructor(private readonly clock: () => number = Date.now) {}

  async putAgent(status: AgentStatus, ttlSeconds: number, nowMs: number) {
    this.agent = { status: { ...status }, expiresAt: this.clock() + ttlSeconds * 1000 };
    this.lastSeen = nowMs;
  }

  async clearAgent(nowMs: number) {
    this.agent = null;
    this.lastSeen = nowMs;
  }

  async getAgent() {
    if (!this.agent || this.agent.expiresAt <= this.clock()) return null;
    return { ...this.agent.status };
  }

  async getLastSeen() {
    return this.lastSeen;
  }

  async getAgentKeyHash() {
    return this.keyHash;
  }

  async setAgentKeyHash(hash: string) {
    this.keyHash = hash;
  }

  async createPairCode(code: string, ttlSeconds: number) {
    this.codes.set(code, this.clock() + ttlSeconds * 1000);
  }

  async consumePairCode(code: string) {
    const exp = this.codes.get(code);
    this.codes.delete(code);
    return exp !== undefined && exp > this.clock();
  }

  async getSessionVersion() {
    return this.sessionVersion;
  }

  async bumpSessionVersion() {
    return ++this.sessionVersion;
  }
}

/**
 * True when Redis credentials are set, under either naming: Upstash's own
 * (UPSTASH_REDIS_REST_*) or the KV_REST_API_* names that the Vercel
 * Marketplace integration sets. Redis.fromEnv() reads both.
 */
export function redisConfigured(): boolean {
  const env = process.env;
  return Boolean(
    (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL) && (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN),
  );
}

let store: Store | null | undefined;

/**
 * Returns the shared store. Without Upstash credentials it falls back to
 * memory outside production (state is lost on restart) and returns null in
 * production, where callers answer 503.
 */
export function getStore(): Store | null {
  if (store !== undefined) return store;
  if (redisConfigured()) {
    store = new UpstashStore(Redis.fromEnv());
  } else if (process.env.NODE_ENV !== "production") {
    console.warn("Store: Upstash credentials missing; using in-memory store (development only)");
    store = new MemoryStore();
  } else {
    console.error("Store: Redis credentials (UPSTASH_REDIS_REST_* or KV_REST_API_*) are required in production");
    store = null;
  }
  return store;
}

/** Replaces the shared store; for tests. */
export function setStoreForTesting(s: Store | null | undefined) {
  store = s;
}
