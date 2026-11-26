import http from 'node:http';
import express from 'express';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AI_RATE_LIMIT_PER_MIN,
  SlidingWindowRateLimiter,
  extractClientKey,
  normalizeClientIp,
  parseNonNegativeIntEnv,
  parsePositiveIntEnv,
} from '../src/utils/aiRateLimiter';

describe('SlidingWindowRateLimiter', () => {
  it('allows up to 10 inquiries per minute and blocks the 11th without extending lockout', () => {
    const limiter = new SlidingWindowRateLimiter({
      limit: DEFAULT_AI_RATE_LIMIT_PER_MIN,
      windowMs: 60_000,
    });
    const baseTime = 1_700_000_000_000;

    for (let i = 0; i < 10; i++) {
      const res = limiter.consume('203.0.113.10', baseTime + i * 1000);
      expect(res.allowed).toBe(true);
      expect(res.limit).toBe(10);
      expect(res.remaining).toBe(9 - i);
      expect(res.retryAfterSeconds).toBe(0);
    }

    const blocked = limiter.consume('203.0.113.10', baseTime + 15_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.resetAt).toBe(baseTime + 60_000);
    expect(blocked.retryAfterSeconds).toBe(45);

    // Repeated rejected inquiries must not extend resetAt
    const blockedAgain = limiter.consume('203.0.113.10', baseTime + 50_000);
    expect(blockedAgain.allowed).toBe(false);
    expect(blockedAgain.resetAt).toBe(baseTime + 60_000);
    expect(blockedAgain.retryAfterSeconds).toBe(10);
  });

  it('enforces a true sliding window (no 2x burst across minute boundaries)', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 10, windowMs: 60_000 });
    const t0 = 1_700_000_000_000;

    // 10 inquiries spaced 100ms apart starting at t0 + 50s
    for (let i = 0; i < 10; i++) {
      expect(limiter.consume('user-a', t0 + 50_000 + i * 100).allowed).toBe(true);
    }

    // At t0 + 70s (only 20s later), still within the 60s window
    expect(limiter.consume('user-a', t0 + 70_000).allowed).toBe(false);

    // Once only the earliest inquiry ages past 60s (t0 + 50s + 60s + 1ms), one slot opens
    const reopened = limiter.consume('user-a', t0 + 110_001);
    expect(reopened.allowed).toBe(true);
    expect(reopened.remaining).toBe(0);

    // Immediate next inquiry before the second inquiry ages out is blocked again
    expect(limiter.consume('user-a', t0 + 110_050).allowed).toBe(false);
  });

  it('isolates rate-limit buckets per user key', () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 10, windowMs: 60_000 });
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 10; i++) {
      expect(limiter.consume('user-a', t0 + i).allowed).toBe(true);
    }
    expect(limiter.consume('user-a', t0 + 100).allowed).toBe(false);

    const userB = limiter.consume('user-b', t0 + 100);
    expect(userB.allowed).toBe(true);
    expect(userB.remaining).toBe(9);
  });

  it('prunes expired keys before evicting oldest keys when maxKeys is exceeded', () => {
    const limiter = new SlidingWindowRateLimiter({
      limit: 10,
      windowMs: 60_000,
      maxKeys: 3,
    });
    const t0 = 1_700_000_000_000;

    limiter.consume('expired-1', t0);
    limiter.consume('expired-2', t0 + 1000);
    limiter.consume('active-1', t0 + 50_000);

    // At t0 + 65_000, expired-1 and expired-2 are older than 60s and should be pruned
    limiter.consume('active-2', t0 + 65_000);
    expect(limiter.size()).toBe(2);

    // Adding two more active users exceeds maxKeys=3 and evicts oldest active key (active-1)
    limiter.consume('active-3', t0 + 66_000);
    limiter.consume('active-4', t0 + 67_000);
    expect(limiter.size()).toBe(3);

    // active-4 should still retain its existing count (remaining 8 after second call)
    const active4Second = limiter.consume('active-4', t0 + 68_000);
    expect(active4Second.remaining).toBe(8);
  });

  it('rejects invalid non-positive or non-finite constructor options', () => {
    expect(() => new SlidingWindowRateLimiter({ limit: 0 })).toThrow(RangeError);
    expect(() => new SlidingWindowRateLimiter({ windowMs: -100 })).toThrow(RangeError);
    expect(() => new SlidingWindowRateLimiter({ maxKeys: Number.NaN })).toThrow(RangeError);
  });
});

describe('extractClientKey & normalizeClientIp', () => {
  it('resolves the rightmost trusted hop and ignores spoofed leftmost X-Forwarded-For values', () => {
    expect(
      extractClientKey({ 'x-forwarded-for': '1.2.3.4, 203.0.113.10' }, '127.0.0.1', 1)
    ).toBe('203.0.113.10');
    expect(
      extractClientKey(
        { 'x-forwarded-for': '9.9.9.9, 203.0.113.10, 10.0.0.1' },
        '127.0.0.1',
        2
      )
    ).toBe('203.0.113.10');
  });

  it('ignores X-Forwarded-For completely when trustedProxyHops is 0', () => {
    expect(
      extractClientKey({ 'x-forwarded-for': '1.2.3.4, 203.0.113.10' }, '192.0.2.5', 0)
    ).toBe('192.0.2.5');
  });

  it('falls back to fallbackIp or unknown when x-forwarded-for is absent or blank', () => {
    expect(extractClientKey({ 'x-forwarded-for': '   ' }, ' 192.0.2.5 ')).toBe('192.0.2.5');
    expect(extractClientKey({}, undefined)).toBe('unknown');
  });

  it('normalizes IPv4-mapped IPv6 addresses and blank IPs', () => {
    expect(normalizeClientIp('::ffff:203.0.113.10')).toBe('203.0.113.10');
    expect(normalizeClientIp('   ')).toBe('unknown');
    expect(normalizeClientIp(undefined)).toBe('unknown');
  });
});

describe('env integer parsers', () => {
  it('parses positive integers and falls back on invalid inputs', () => {
    expect(parsePositiveIntEnv('15', 10)).toBe(15);
    expect(parsePositiveIntEnv('12.9', 10)).toBe(12);
    expect(parsePositiveIntEnv('0', 10)).toBe(10);
    expect(parsePositiveIntEnv('-5', 10)).toBe(10);
    expect(parsePositiveIntEnv('abc', 10)).toBe(10);
    expect(parsePositiveIntEnv('   ', 10)).toBe(10);
    expect(parsePositiveIntEnv(undefined, 10)).toBe(10);
  });

  it('parses non-negative integers including 0 and falls back on negative/invalid inputs', () => {
    expect(parseNonNegativeIntEnv('0', 1)).toBe(0);
    expect(parseNonNegativeIntEnv('2', 1)).toBe(2);
    expect(parseNonNegativeIntEnv('-1', 1)).toBe(1);
    expect(parseNonNegativeIntEnv('bad', 1)).toBe(1);
    expect(parseNonNegativeIntEnv(undefined, 1)).toBe(1);
  });
});

describe('Express trust proxy + rate limiter HTTP integration', () => {
  it('blocks rotating leftmost X-Forwarded-For spoofing on the 11th request with HTTP 429', async () => {
    const app = express();
    app.set('trust proxy', 1);
    const limiter = new SlidingWindowRateLimiter({ limit: 10, windowMs: 60_000 });

    app.post('/api/ai/copilot', (req, res) => {
      const clientKey = normalizeClientIp(req.ip);
      const rateCheck = limiter.consume(clientKey);
      res.setHeader('X-RateLimit-Limit', String(rateCheck.limit));
      res.setHeader('X-RateLimit-Remaining', String(rateCheck.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(rateCheck.resetAt / 1000)));
      if (!rateCheck.allowed) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
        res.status(429).json({
          provider: 'rate_limiter',
          limit: rateCheck.limit,
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        });
        return;
      }
      res.status(200).json({ ok: true, clientKey });
    });

    const server = await new Promise<http.Server>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });

    try {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Expected numeric server port');
      }
      const url = `http://127.0.0.1:${address.port}/api/ai/copilot`;

      for (let i = 0; i < 10; i++) {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'X-Forwarded-For': `198.51.100.${i + 1}, 203.0.113.10`,
          },
        });
        expect(res.status).toBe(200);
        expect(res.headers.get('x-ratelimit-limit')).toBe('10');
        expect(res.headers.get('x-ratelimit-remaining')).toBe(String(9 - i));
        const body = await res.json();
        expect(body.clientKey).toBe('203.0.113.10');
      }

      // 11th request with a brand-new spoofed left IP must still hit the 203.0.113.10 bucket
      const blockedRes = await fetch(url, {
        method: 'POST',
        headers: {
          'X-Forwarded-For': '198.51.100.250, 203.0.113.10',
        },
      });
      expect(blockedRes.status).toBe(429);
      expect(blockedRes.headers.get('x-ratelimit-limit')).toBe('10');
      expect(blockedRes.headers.get('x-ratelimit-remaining')).toBe('0');
      expect(Number(blockedRes.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
