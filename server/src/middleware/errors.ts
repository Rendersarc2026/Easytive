import type { ErrorRequestHandler, RequestHandler } from "express";

export type ErrorDetail = { path: string; message: string };

/** An error the client is meant to see. Anything else becomes a bare 500. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = () => {
  throw new ApiError(404, "not_found", "Not found.");
};

/** Errors thrown by Express and its body parser carry a 4xx `status`. */
function fromExpress(err: unknown): ApiError | null {
  const { status, type } = (err ?? {}) as { status?: unknown; type?: unknown };
  if (typeof status !== "number" || status < 400 || status > 499) return null;
  if (type === "entity.parse.failed") return new ApiError(400, "invalid_json", "The request body is not valid JSON.");
  if (type === "entity.too.large") return new ApiError(413, "body_too_large", "The request body is too large.");
  return new ApiError(status, "bad_request", "The request could not be read.");
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const known = err instanceof ApiError ? err : fromExpress(err);
  if (!known) req.log?.error({ err }, "unexpected error");
  const { status, code, message, details } = known ?? new ApiError(500, "internal_error", "Something went wrong. Please try again.");
  res.status(status).json({ error: { code, message, requestId: req.id, details } });
};
