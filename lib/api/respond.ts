import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { serialize } from "./serialize";

/** Uniform error codes → HTTP status (design §5.2). */
export const ERROR_STATUS = {
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_FAILED: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  NOT_IMPLEMENTED: 501,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
  }
}

// Convenience factories for the common business errors.
export const notFound = (msg = "Not found") => new ApiError("NOT_FOUND", msg);
export const badRequest = (msg = "Bad request", details?: unknown) =>
  new ApiError("BAD_REQUEST", msg, details);
export const conflict = (msg: string, details?: unknown) => new ApiError("CONFLICT", msg, details);
export const forbidden = (msg = "Forbidden") => new ApiError("FORBIDDEN", msg);
export const unauthenticated = (msg = "Not authenticated") => new ApiError("UNAUTHENTICATED", msg);

export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(serialize(data), { status: 200, ...init });
}

export function created<T>(data: T): NextResponse {
  return NextResponse.json(serialize(data), { status: 201 });
}

export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

/** `{ data, page }` for keyset-paginated lists. */
export function page<T>(data: T[], nextCursor: string | null): NextResponse {
  return NextResponse.json(serialize({ data, page: { nextCursor, hasMore: nextCursor !== null } }));
}

export function failure(code: ErrorCode, message: string, details?: unknown): NextResponse {
  return NextResponse.json(
    { error: { code, message, details, requestId: randomUUID() } },
    { status: ERROR_STATUS[code] },
  );
}

/** Map a Postgres (postgres-js) error by SQLSTATE to a clean client error. */
function pgErrorToApi(
  err: unknown,
): { code: ErrorCode; message: string; details?: unknown } | null {
  if (typeof err !== "object" || err === null) return null;
  const code = (err as { code?: unknown }).code;
  if (typeof code !== "string") return null;
  const constraint = (err as { constraint_name?: string }).constraint_name;
  switch (code) {
    case "23505": // unique_violation
      return { code: "CONFLICT", message: "Violates a uniqueness rule", details: { constraint } };
    case "23503": // foreign_key_violation
      return {
        code: "CONFLICT",
        message: "Referenced resource is missing or still in use",
        details: { constraint },
      };
    case "23514": // check_violation
      return { code: "VALIDATION_FAILED", message: "Violates a database constraint", details: { constraint } };
    case "23502": // not_null_violation
      return { code: "VALIDATION_FAILED", message: "A required value is missing", details: { constraint } };
    case "22P02": // invalid_text_representation (bad uuid/enum)
      return { code: "BAD_REQUEST", message: "Malformed value" };
    default:
      return null;
  }
}

/** Normalize any thrown value into the error envelope. */
export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof ApiError) return failure(err.code, err.message, err.details);
  if (err instanceof ZodError) {
    return failure(
      "VALIDATION_FAILED",
      "Request validation failed",
      err.issues.map((i) => ({ path: i.path.join("."), code: i.code, message: i.message })),
    );
  }
  const pg = pgErrorToApi(err);
  if (pg) return failure(pg.code, pg.message, pg.details);
  console.error("[api] unhandled error:", err);
  return failure("INTERNAL", "Internal server error");
}

type Ctx = { params: Promise<Record<string, string>> };
type Handler = (req: Request, ctx: Ctx) => Promise<NextResponse> | NextResponse;

/** Wrap a route handler so thrown ApiError/ZodError become proper responses. */
export function route(handler: Handler): Handler {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

/** Parse a JSON body, throwing a clean 400 on malformed JSON. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest("Invalid JSON body");
  }
}
