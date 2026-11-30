import { NextResponse, type NextRequest } from "next/server";
import { apiError } from "@/lib/api/response";

export type RateLimitConfig = {
  /** Logical endpoint bucket name (e.g. "ai_clinical", "search", "icd_proxy"). */
  bucket: string;
  /** Maximum requests allowed within `windowMs`. */
  limit: number;
  /** Sliding window size in milliseconds. */
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
};

type WindowStore = Map<string, number[]>;

const MAX_BUCKETS = 10_000;
const globalStore = globalThis as unknown as { __mediqRateLimitStore?: WindowStore };

function getStore(): WindowStore {
  if (!globalStore.__mediqRateLimitStore) {
    globalStore.__mediqRateLimitStore = new Map<string, number[]>();
  }
  return globalStore.__mediqRateLimitStore;
}

/** Reset the in-memory sliding window store (primarily for isolated unit tests). */
export function resetRateLimitStore() {
  getStore().clear();
}

/** Extract best-effort client IP without spoofing trust beyond standard reverse-proxy headers. */
export function extractClientIp(request: Pick<NextRequest, "headers">): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "anonymous-client";
}

/**
 * Deterministic sliding-window rate limiter (Blueprint §37, API_SPECIFICATION §4).
 * Bounds memory usage cleanly by pruning stale buckets when active keys exceed MAX_BUCKETS.
 */
export function checkRateLimit(
  subjectKey: string,
  config: RateLimitConfig,
  nowMs = Date.now(),
): RateLimitResult {
  const store = getStore();
  const compositeKey = `${config.bucket}:${subjectKey}`;
  const cutoff = nowMs - config.windowMs;

  if (store.size >= MAX_BUCKETS && !store.has(compositeKey)) {
    for (const [key, timestamps] of store.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) store.delete(key);
      else store.set(key, fresh);
      if (store.size < MAX_BUCKETS * 0.8) break;
    }
    if (store.size >= MAX_BUCKETS) {
      const oldestKey = store.keys().next().value;
      if (oldestKey) store.delete(oldestKey);
    }
  }

  const existing = (store.get(compositeKey) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= config.limit) {
    const oldest = existing[0] ?? nowMs;
    const resetAtMs = oldest + config.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    store.set(compositeKey, existing);
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds,
    };
  }

  const updated = [...existing, nowMs];
  store.set(compositeKey, updated);
  const resetAtMs = (updated[0] ?? nowMs) + config.windowMs;
  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - updated.length),
    resetAtMs,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
  };
}

/** Presets calibrated for MEDIQ Phase 5 Pilot SLA and abuse protection. */
export const API_RATE_LIMITS = {
  aiWorkflow: { bucket: "ai_workflow", limit: 20, windowMs: 60_000 },
  vivaTurn: { bucket: "viva_turn", limit: 24, windowMs: 60_000 },
  clinicalCaseWrite: { bucket: "case_write", limit: 30, windowMs: 60_000 },
  drugSafetyCheck: { bucket: "drug_safety", limit: 60, windowMs: 60_000 },
  search: { bucket: "search", limit: 60, windowMs: 60_000 },
  icdProxy: { bucket: "icd_proxy", limit: 90, windowMs: 60_000 },
  dataExport: { bucket: "data_export", limit: 6, windowMs: 600_000 },
} satisfies Record<string, RateLimitConfig>;

/**
 * Enforces sliding-window rate limiting on an API route and attaches standard
 * `X-RateLimit-*` / `Retry-After` headers when rejected with HTTP 429.
 */
export function enforceApiRateLimit(
  request: NextRequest,
  config: RateLimitConfig,
  userId?: string | null,
): { ok: true; headers: Record<string, string> } | { ok: false; response: NextResponse } {
  const subject = userId ? `user:${userId}` : `ip:${extractClientIp(request)}`;
  const res = checkRateLimit(subject, config);
  const baseHeaders: Record<string, string> = {
    "X-RateLimit-Limit": String(res.limit),
    "X-RateLimit-Remaining": String(res.remaining),
    "X-RateLimit-Reset": String(Math.ceil(res.resetAtMs / 1000)),
  };

  if (!res.allowed) {
    const errRes = apiError(
      "rate_limited",
      `Rate limit exceeded for ${config.bucket}. Retry in ${res.retryAfterSeconds}s.`,
      429,
    );
    Object.entries(baseHeaders).forEach(([k, v]) => errRes.headers.set(k, v));
    errRes.headers.set("Retry-After", String(res.retryAfterSeconds));
    return { ok: false, response: errRes };
  }

  return { ok: true, headers: baseHeaders };
}
