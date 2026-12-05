import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type LimitResult = { success: boolean; reset: number };

export interface Limiter {
  limit(key: string): Promise<LimitResult>;
}

/** Sliding-window limiter kept in memory, for tests and local development. */
export class MemoryLimiter implements Limiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly clock: () => number = Date.now,
  ) {}

  async limit(key: string): Promise<LimitResult> {
    const now = this.clock();
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - this.windowMs);
    const success = recent.length < this.max;
    if (success) recent.push(now);
    this.hits.set(key, recent);
    return { success, reset: (recent[0] ?? now) + this.windowMs };
  }
}

const WINDOW_MINUTES = 15;

function makeLimiter(prefix: string, max: number): Limiter | null {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    return new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(max, `${WINDOW_MINUTES} m`),
      prefix,
    });
  }
  if (process.env.NODE_ENV !== "production") return new MemoryLimiter(max, WINDOW_MINUTES * 60_000);
  console.error("RateLimit: Upstash credentials missing in production", { prefix });
  return null;
}

let limiters: { login: Limiter | null; pair: Limiter | null } | undefined;

/** 5 login attempts and 10 pairing attempts per IP per 15 minutes. */
export function getLimiters() {
  limiters ??= { login: makeLimiter("hc:rl:login", 5), pair: makeLimiter("hc:rl:pair", 10) };
  return limiters;
}

/** Replaces the shared limiters; for tests. */
export function setLimitersForTesting(l: typeof limiters) {
  limiters = l;
}
