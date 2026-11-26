export const DEFAULT_AI_RATE_LIMIT_PER_MIN = 10;
export const DEFAULT_AI_RATE_WINDOW_MS = 60_000;
export const DEFAULT_AI_RATE_MAX_KEYS = 5_000;

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface SlidingWindowRateLimiterOptions {
  limit?: number;
  windowMs?: number;
  maxKeys?: number;
}

/**
 * Parse a positive integer from an environment variable, returning `fallback`
 * when the value is missing, non-numeric, or less than 1.
 */
export function parsePositiveIntEnv(
  raw: string | undefined,
  fallback: number
): number {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.floor(parsed);
}

/**
 * Parse a non-negative integer from an environment variable, returning `fallback`
 * when the value is missing, non-numeric, non-finite, or negative.
 */
export function parseNonNegativeIntEnv(
  raw: string | undefined,
  fallback: number
): number {
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.floor(parsed);
}

/**
 * Normalize an IP string (stripping IPv4-mapped IPv6 prefixes) for rate-limit keys.
 */
export function normalizeClientIp(ip: string | undefined): string {
  const trimmed = typeof ip === 'string' ? ip.trim() : '';
  if (!trimmed) return 'unknown';
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) || 'unknown' : trimmed;
}

/**
 * Derive a stable per-user client key from proxy headers using right-to-left
 * trusted proxy hop counting (resistant to leftmost X-Forwarded-For spoofing).
 */
export function extractClientKey(
  headers: Record<string, string | string[] | undefined>,
  fallbackIp?: string,
  trustedProxyHops = 1
): string {
  if (trustedProxyHops >= 1) {
    const rawForwarded = headers['x-forwarded-for'];
    const forwardedStr = Array.isArray(rawForwarded)
      ? rawForwarded[rawForwarded.length - 1]
      : rawForwarded;
    if (typeof forwardedStr === 'string') {
      const ips = forwardedStr
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean);
      if (ips.length > 0) {
        const idx = Math.max(0, ips.length - Math.floor(trustedProxyHops));
        return normalizeClientIp(ips[idx]);
      }
    }
  }
  return normalizeClientIp(fallbackIp);
}

function assertPositiveIntOption(name: string, value: number): number {
  if (!Number.isFinite(value) || value < 1) {
    throw new RangeError(`${name} must be a finite number >= 1 (received ${value})`);
  }
  return Math.floor(value);
}

/**
 * In-memory sliding-window rate limiter with bounded key capacity.
 */
export class SlidingWindowRateLimiter {
  readonly limit: number;
  readonly windowMs: number;
  readonly maxKeys: number;
  private readonly store = new Map<string, number[]>();

  constructor(options: SlidingWindowRateLimiterOptions = {}) {
    this.limit = assertPositiveIntOption(
      'limit',
      options.limit ?? DEFAULT_AI_RATE_LIMIT_PER_MIN
    );
    this.windowMs = assertPositiveIntOption(
      'windowMs',
      options.windowMs ?? DEFAULT_AI_RATE_WINDOW_MS
    );
    this.maxKeys = assertPositiveIntOption(
      'maxKeys',
      options.maxKeys ?? DEFAULT_AI_RATE_MAX_KEYS
    );
  }

  consume(rawKey: string, now = Date.now()): RateLimitCheckResult {
    const key = rawKey.trim() || 'unknown';
    const cutoff = now - this.windowMs;
    const existing = this.store.get(key);
    const recent = existing ? existing.filter((ts) => ts > cutoff) : [];

    if (recent.length >= this.limit) {
      // Refresh recency without recording the rejected timestamp so retries do not extend the lockout.
      this.store.delete(key);
      this.store.set(key, recent);
      const resetAt = recent[0] + this.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    recent.push(now);
    this.store.delete(key);
    this.store.set(key, recent);

    if (this.store.size > this.maxKeys) {
      this.pruneAndEvict(cutoff);
    }

    const resetAt = recent[0] + this.windowMs;
    return {
      allowed: true,
      limit: this.limit,
      remaining: this.limit - recent.length,
      resetAt,
      retryAfterSeconds: 0,
    };
  }

  size(): number {
    return this.store.size;
  }

  private pruneAndEvict(cutoff: number): void {
    for (const [k, timestamps] of this.store.entries()) {
      const latest = timestamps[timestamps.length - 1];
      if (latest === undefined || latest <= cutoff) {
        this.store.delete(k);
      }
    }
    while (this.store.size > this.maxKeys) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }
}
