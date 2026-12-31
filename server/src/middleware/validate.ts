import type { Request, RequestHandler, Response } from "express";
import { z } from "zod";
import { ApiError, type ErrorDetail } from "./errors.js";
import { PAGE_SIZE, PAGE_SIZES } from "../shared/pages.js";

type Schemas = { params?: z.ZodObject; query?: z.ZodObject; body?: z.ZodObject };
type Part<S> = S extends z.ZodObject ? z.output<S> : Record<string, never>;
export type Input<S extends Schemas> = { params: Part<S["params"]>; query: Part<S["query"]>; body: Part<S["body"]> };

const PARTS = ["params", "query", "body"] as const;
const NOTHING = z.object({});

/** Where the first null character is. It is valid JSON, but Postgres can't store or search for it. */
function findNull(value: unknown, path: string): string | null {
  if (typeof value === "string") return value.includes("\0") ? path : null;
  if (typeof value !== "object" || value === null) return null;
  for (const [key, inner] of Object.entries(value)) {
    const found = findNull(inner, `${path}.${key}`);
    if (found) return found;
  }
  return null;
}

/** Enough to mark every field of a form. A body can hold thousands of mistakes, and the answer must stay small. */
const MAX_DETAILS = 50;

/**
 * Handlers for one route: check params, query and body, then call `handler`
 * with the parsed values. A part with no schema must be empty, and unknown
 * top-level fields are refused. Use z.strictObject for objects nested deeper.
 *
 *   router.post("/items/:id", endpoint({ params, body }, async (input, req, res) => { … }))
 */
export function endpoint<S extends Schemas>(
  schemas: S,
  handler: (input: Input<S>, req: Request, res: Response) => unknown,
): RequestHandler {
  const strict = PARTS.map((part) => [part, (schemas[part] ?? NOTHING).strict()] as const);

  return async (req, res) => {
    const input: Record<string, unknown> = {};
    const details: ErrorDetail[] = [];
    for (const [part, schema] of strict) {
      const result = await schema.safeParseAsync(req[part] ?? {});
      if (!result.success) {
        details.push(...result.error.issues.slice(0, MAX_DETAILS).map((i) => ({ path: [part, ...i.path].join("."), message: i.message })));
        continue;
      }
      input[part] = result.data;
      // Only what the schema let through: anything else could be of any size or depth.
      const path = findNull(result.data, part);
      if (path) details.push({ path, message: "Contains a character that can’t be used." });
    }
    if (details.length) throw new ApiError(400, "validation_failed", "Some of the information sent is not valid.", details);
    await handler(input as Input<S>, req, res);
  };
}

/** The page of a list, from 1. */
export const pageNumber = z.coerce.number().int().min(1).max(100_000).default(1);
/** How many rows of it. Only the sizes offered, so nobody can ask for everything. */
export const pageSize = z.coerce.number().pipe(z.literal(PAGE_SIZES)).default(PAGE_SIZE);
export const pageQuery = z.object({ page: pageNumber, size: pageSize });
