import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "validation_error"
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "upstream_unavailable"
  | "internal_error";

export type ApiMetadata = {
  requestId: string;
  timestamp: string;
  version: "v1";
};

export type ApiEnvelope<T> =
  | {
      success: true;
      data: T;
      error: null;
      metadata: ApiMetadata;
    }
  | {
      success: false;
      data: null;
      error: {
        code: ApiErrorCode;
        message: string;
        details?: unknown[];
      };
      metadata: ApiMetadata;
    };

export function createApiMetadata(): ApiMetadata {
  return {
    requestId: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    version: "v1",
  };
}

export function apiOk<T>(data: T, init?: { status?: number; cacheControl?: string }) {
  const payload: ApiEnvelope<T> = {
    success: true,
    data,
    error: null,
    metadata: createApiMetadata(),
  };
  return NextResponse.json(payload, {
    status: init?.status ?? 200,
    headers: {
      "Cache-Control": init?.cacheControl ?? "private, no-store",
    },
  });
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  status: number,
  details?: unknown[],
) {
  const payload: ApiEnvelope<never> = {
    success: false,
    data: null,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
    metadata: createApiMetadata(),
  };
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}
