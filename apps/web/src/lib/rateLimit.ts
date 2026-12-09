import type { APIContext } from "astro";

export interface RateLimitConfig {
  /** Logical bucket prefix (e.g. "consultations", "download", "admin") */
  prefix: string;
  /** Maximum requests allowed within windowSeconds */
  limit: number;
  /** Window duration in seconds */
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetUnix: number;
  retryAfterSeconds: number;
  headers: Record<string, string>;
}

// Local in-memory fallback when Upstash Redis is not configured (e.g. local dev)
const localStore = new Map<string, { count: number; resetAtMs: number }>();

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

function buildHeaders(
  limit: number,
  remaining: number,
  resetUnix: number,
  retryAfterSeconds?: number
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(Math.max(0, remaining)),
    "X-RateLimit-Reset": String(resetUnix),
  };
  if (retryAfterSeconds !== undefined && retryAfterSeconds > 0) {
    headers["Retry-After"] = String(retryAfterSeconds);
  }
  return headers;
}

function checkLocalFallback(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const nowMs = Date.now();
  const windowMs = windowSeconds * 1000;
  const bucketId = Math.floor(nowMs / windowMs);
  const fullKey = `${key}:${bucketId}`;
  const resetAtMs = (bucketId + 1) * windowMs;
  const resetUnix = Math.ceil(resetAtMs / 1000);

  // Opportunistic cleanup to keep memory bounded
  if (localStore.size > 2000) {
    for (const [k, entry] of localStore.entries()) {
      if (entry.resetAtMs <= nowMs) localStore.delete(k);
    }
  }

  const existing = localStore.get(fullKey);
  const count = existing ? existing.count + 1 : 1;
  localStore.set(fullKey, { count, resetAtMs });

  const allowed = count <= limit;
  const remaining = Math.max(0, limit - count);
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

  return {
    allowed,
    limit,
    remaining,
    resetUnix,
    retryAfterSeconds,
    headers: buildHeaders(limit, remaining, resetUnix, allowed ? undefined : retryAfterSeconds),
  };
}

/**
 * Fixed-window atomic rate limiter backed by Upstash Redis REST API,
 * falling back to an in-memory bucket if Upstash env vars are absent or unreachable.
 */
export async function checkRateLimit(
  context: APIContext,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const ip = getClientIp(context.request);
  const nowSec = Math.floor(Date.now() / 1000);
  const windowId = Math.floor(nowSec / config.windowSeconds);
  const resetUnix = (windowId + 1) * config.windowSeconds;
  const redisKey = `rl:${config.prefix}:${ip}:${windowId}`;

  const env = (context.locals as any).runtime?.env;
  const redisUrl =
    env?.UPSTASH_REDIS_REST_URL ||
    import.meta.env.UPSTASH_REDIS_REST_URL ||
    (typeof process !== "undefined" ? process.env.UPSTASH_REDIS_REST_URL : undefined);
  const redisToken =
    env?.UPSTASH_REDIS_REST_TOKEN ||
    import.meta.env.UPSTASH_REDIS_REST_TOKEN ||
    (typeof process !== "undefined" ? process.env.UPSTASH_REDIS_REST_TOKEN : undefined);

  if (!redisUrl || !redisToken) {
    return checkLocalFallback(`rl:${config.prefix}:${ip}`, config.limit, config.windowSeconds);
  }

  try {
    const res = await fetch(`${redisUrl.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, config.windowSeconds + 5, "NX"],
      ]),
    });

    if (!res.ok) {
      return checkLocalFallback(`rl:${config.prefix}:${ip}`, config.limit, config.windowSeconds);
    }

    const results = (await res.json()) as Array<{ result?: number }>;
    const count = Number(results?.[0]?.result ?? 1);
    const allowed = count <= config.limit;
    const remaining = Math.max(0, config.limit - count);
    const retryAfterSeconds = allowed ? 0 : Math.max(1, resetUnix - nowSec);

    return {
      allowed,
      limit: config.limit,
      remaining,
      resetUnix,
      retryAfterSeconds,
      headers: buildHeaders(
        config.limit,
        remaining,
        resetUnix,
        allowed ? undefined : retryAfterSeconds
      ),
    };
  } catch {
    return checkLocalFallback(`rl:${config.prefix}:${ip}`, config.limit, config.windowSeconds);
  }
}

export function rateLimitExceededResponse(result: RateLimitResult): Response {
  return new Response(
    JSON.stringify({
      error: "Too many requests. Please wait a moment and try again.",
      retryAfterSeconds: result.retryAfterSeconds,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        ...result.headers,
      },
    }
  );
}
