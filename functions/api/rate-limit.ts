// Rate limiting for the chat endpoint, built on the Workers Cache API.
//
// Why the Cache API: Pages Functions support only a subset of Workers bindings,
// and the Rate Limiting binding is not one of them. The Cache API needs no
// binding, no dashboard setup and no extra cost.
//
// What it is and is not:
// - Counters live in the cache of the Cloudflare location that served the
//   request, so limits apply per location, not worldwide.
// - Read-then-write is not atomic, so a burst of parallel requests can slip a
//   few past the limit.
// That is fine for the goal here, which is to stop one visitor or one script
// from running up the Anthropic bill. It is not an exact quota.

export interface RateRule {
  /** Short name, used in the cache key and in logs. */
  name: string;
  /** Requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

export interface RateResult {
  ok: boolean;
  /** Name of the rule that refused the request. */
  rule?: string;
  /** Seconds until the refusing window resets. */
  retryAfter?: number;
}

interface Counter {
  count: number;
  resetAt: number;
}

// The host never resolves. It only namespaces the cache keys.
const KEY_BASE = 'https://rate-limit.internal/chat';

function keyFor(rule: RateRule, subject: string): Request {
  return new Request(`${KEY_BASE}/${rule.name}/${encodeURIComponent(subject)}`);
}

async function read(cache: Cache, key: Request): Promise<Counter | null> {
  const hit = await cache.match(key);
  if (!hit) return null;
  try {
    const data = (await hit.json()) as Partial<Counter>;
    if (typeof data.count !== 'number' || typeof data.resetAt !== 'number') return null;
    return { count: data.count, resetAt: data.resetAt };
  } catch {
    return null;
  }
}

/**
 * Checks every rule for its subject and, when all pass, counts the request
 * against each of them. A refused request is not counted, so a blocked client
 * recovers when its window ends.
 */
export async function checkRateLimits(
  checks: Array<{ rule: RateRule; subject: string }>,
  now: number = Date.now()
): Promise<RateResult> {
  // `caches.default` is the Workers global cache; the DOM lib types don't know it.
  const cache = (caches as unknown as { default: Cache }).default;

  const states: Array<{ key: Request; rule: RateRule; counter: Counter }> = [];
  for (const { rule, subject } of checks) {
    const key = keyFor(rule, subject);
    const stored = await read(cache, key);
    const counter: Counter =
      stored && stored.resetAt > now
        ? stored
        : { count: 0, resetAt: now + rule.windowSeconds * 1000 };

    if (counter.count >= rule.limit) {
      return {
        ok: false,
        rule: rule.name,
        retryAfter: Math.max(1, Math.ceil((counter.resetAt - now) / 1000)),
      };
    }
    states.push({ key, rule, counter });
  }

  await Promise.all(
    states.map(({ key, counter }) => {
      const ttl = Math.max(1, Math.ceil((counter.resetAt - now) / 1000));
      const body = JSON.stringify({ count: counter.count + 1, resetAt: counter.resetAt });
      return cache.put(
        key,
        new Response(body, {
          headers: {
            'content-type': 'application/json',
            // The cache drops the entry when the window ends.
            'cache-control': `max-age=${ttl}`,
          },
        })
      );
    })
  );

  return { ok: true };
}
