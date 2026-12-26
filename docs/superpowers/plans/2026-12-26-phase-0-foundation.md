# Phase 0: Foundation, implementation plan

**Goal:** a local-only Express + Prisma API beside the Next.js site, reachable at `/api/v1` only when `SHOP_ENABLED=true`.
**Spec:** `docs/ecommerce-development-plan.md` sections 4 to 6.
**Stack:** Express 5.3.0, Zod 4.6.7, Prisma 7.10.1 (CLI, client, adapter-pg), pino, helmet, express-rate-limit, vitest, TypeScript 5.

## Constraints

- API, Prisma config and seed refuse any database that is not local `easytive_dev` or `easytive_test`.
- Prisma owns schema `shop` only. Every table: RLS on, no grants to `public`, `anon`, `authenticated`; soft delete with `is_active`.
- Every route validates params, query and body; unknown fields are rejected.
- Flag off means the site is the same as before.

## Tasks

- [x] **1. Config guard.** `server/src/config/local-database.ts` `assertLocalDatabase(url): void`; `server/src/config/env.ts` `parseEnv(source): Env`, `loadEnv(): Env`. Tests: local accepted; remote host, `?host=` override, wrong database name and non-Postgres URL refused; password never in the error; defaults applied; bad port refused.
- [x] **2. HTTP middleware.** `middleware/errors.ts` (`ApiError`, `notFound`, `errorHandler`), `middleware/validate.ts` `endpoint(schemas, handler)`, `middleware/rate-limit.ts`. Error body: `{ error: { code, message, requestId, details? } }`. Tests: unknown field, wrong type, undeclared input, malformed JSON, oversized body, unexpected error hides its message, limit per client address.
- [x] **3. Prisma.** `prisma.config.ts` (guarded), `store_setting` model, first migration with lockdown, `src/db.ts` `createDb(url)`. Tests: every `shop` table has RLS and no public grants; `easytive` untouched; remote URL refused by the Prisma CLI.
- [x] **4. App.** `src/logger.ts`, `modules/health`, `src/app.ts` `createApp({ env, db, logger })`, `src/server.ts`. Tests: health 200, 503 with database down, 404 shape, security headers, `no-store`, cookies not logged.
- [x] **5. Site link.** `src/lib/shop.ts` `shopEnabled(env)`, `apiRewrites(env)`; `next.config.ts`; `.env.example` files; docs. Tests: flag parsing and rewrites; pages compared with the saved baseline; health through the site with the flag on.
