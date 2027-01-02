<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Easytive — Agent Guide

Website for **Easytive**, a urinary wellness supplement brand. The `main` branch is the pre-launch site (hero video, newsletter footer, About, and The Easy Journal + admin CMS); the full shop lives on `abin/future-update`.

## Stack & Runtime

- **Runtime**: Node `>=24.7` (required for built-in `crypto.argon2` in `src/lib/password.ts`)
- **Framework**: Next.js `16.4.6` (App Router, `cacheComponents: true`, `partialPrefetching: true`, Turbopack), React `19.3.0`, TypeScript `5`
- **Styling**: Tailwind CSS v4 (`src/app/globals.css`) + custom stylesheets (`src/app/site.css` for public pages, `src/app/admin/admin.css` for `/admin`)
- **Database**: Supabase Postgres via `postgres` (`prepare: false` for transaction pooler on port `6543`; session pooler on port `5432` for migrations/scripts)
- **Storage**: Private S3-compatible bucket (Supabase Storage) via `aws4fetch` + `sharp`
- **Deployment**: DigitalOcean droplet, `output: "standalone"` run by systemd behind nginx; daily timer calls `/api/cron/db-ping`. Everything is in `deploy/` (start with `deploy/README.md`). Run exactly one app process: `updateTag` only clears the cache of the process it runs in

## Commands

```bash
npm run dev                         # Start Next.js dev server (Turbopack). SHOP_ENABLED=true in .env.development.local turns the store on for it only
npm run build                       # Production build
npm run lint                        # ESLint (includes custom admin-guard rule)
npx tsc --noEmit                    # Typecheck
npm test                            # Unit tests (language routing, src/i18n)
npm run db:migrate                  # Apply db/migrations/*.sql in order
npm run admin:user -- <email>       # Create admin or issue 72h temp password
npm run admin:unblock [-- <target>] # List or clear IP blocks / account locks
node scripts/upload-media.mjs <f>…  # Upload static media (e.g. hero mp4/jpg)
npm run import:live                 # Local only: copy the live journal, photos and hero videos (replaces local edits)
```

Always run `npx tsc --noEmit && npm run lint` after code changes, and `npm test` (unit tests in `src/lib`, `src/i18n` and `scripts`).

Store API (`server/`, own `package.json`; run `npm --prefix server ci` first):

```bash
npm run api dev                     # Start the API on 127.0.0.1:4000 (reads server/.env)
npm run api test                    # Tests, against the local easytive_test database
npm run api typecheck               # Typecheck the API (the root tsc skips server/)
npm run api db:generate             # Regenerate the Prisma client (git-ignored) after a schema change or fresh install
npm run api db:seed                 # Add the five sample products (local only; safe to repeat)
npm run api db:migrate              # Create and apply a Prisma migration on easytive_dev
```

## Repository Map

- `src/proxy.ts` — Next.js 16 request proxy (replaces `middleware.ts`): picks the language of public pages (rules and tests in `src/i18n/routing.ts`), checks `/admin/*` session cookie shape, and sets `Cache-Control: private, no-store` + `X-Robots-Tag: noindex, nofollow`.
- `src/app/(site)/[lang]/` — Public pages in both languages (`/`, `/about`, `/contact`, `/journal`, `/journal/[slug]`, legal pages, 404), with their own root layout. `src/app/admin/layout.tsx` is the admin's root layout.
- `src/i18n/` — `en.ts` / `ar.ts` (all public text), `config.ts` (languages, `localePath`), `server.ts` (`currentDict()`).
- `src/app/` — `/robots.ts`, `/sitemap.ts`, `/media/[...key]/route.ts`, `/api/cron/db-ping/route.ts`, and `/admin/*`.
- `src/components/` — Shared UI (`Header.tsx`, `Logo.tsx`, `Emphasis.tsx`, `InfiniteMore.tsx`, `PageLoader.tsx`, `WhatsAppButton.tsx`, `sections/*`).
- `src/data/` — `site.ts` (default copy, nav, WhatsApp config, hero media paths), `store.ts` (`getSiteData` merging `easytive.site_content` overrides), `blog.ts` (keyset-paginated journal queries + admin mutations).
- `src/lib/` — `db.ts`, `auth.ts`, `session.ts`, `password.ts`, `rate-limit.ts`, `login-guard.ts`, `media.ts`, `media-path.ts`, `site.ts`.
- `db/migrations/` — Sequential SQL migrations (`0001`–`0014`) for the private `easytive` schema.
- `deploy/` — Server setup: `README.md` (runbook), `deploy.sh`, `nginx/`, `systemd/`. Written for the site without the store API.
- `server/` — Store API: Express 5, Zod, Prisma 7 (see "Store API" below). Plan and history: `docs/ecommerce-development-plan.md`, `docs/ecommerce-changelog.md`.
- `scripts/` — Operational CLI scripts (`migrate.mjs`, `admin-user.mjs`, `unblock.mjs`, `upload-media.mjs`).

## Critical Conventions & Guardrails

### 1. Next.js 16 & Cache Components
- `cacheComponents: true` is enabled in `next.config.ts`. Public data readers (`src/data/blog.ts`, `src/data/store.ts`) use `"use cache"`, `cacheLife("hours")`, and `cacheTag("blog" | "site-content")`.
- Any mutation that changes journal data must call `updateTag("blog")` (see `src/app/admin/(panel)/actions.ts`).
- `params`, `searchParams`, `cookies()`, and `headers()` are async—always `await` them, and wrap request-time reads inside `<Suspense>` where pages use prerendered shells (e.g., `Notice` in `src/app/admin/(panel)/fields.tsx`, `Article` in `src/app/(site)/[lang]/journal/[slug]/page.tsx`).

### Languages (English and Arabic)
- easytive.com opens in English, easytive.ae (`SITE_URL_AE`) in Arabic; the header button switches and a `lang` cookie remembers it. English addresses have no prefix (`/about`, rendered as `/en/about`); Arabic ones start with `/ar`, on both domains.
- The admin is in English only. Its one Arabic part is the "Arabic version" of an article (`blog/post-row.tsx`), which is where Arabic articles are written.
- Never write public text in a component: add it to `src/i18n/en.ts` and `ar.ts` (the store's to `shop.en.ts` and `shop.ar.ts`). Server components read it with `await currentDict()`; give client components and server actions the strings or the `lang` as props/arguments.
- Build internal links with `localePath(lang, path)`, and canonical/absolute page addresses with `langUrl` / `alternates` (`src/lib/site.ts`).
- In CSS use logical properties (`inset-inline-start`, `text-align: start`), not left/right. Arabic-only rules are at the end of `site.css`.
- Store client components get text, language and links from `useShopText()` (`src/components/shop/ShopText.tsx`): `to("/bag")` keeps the language. Put values in with `fill` / `plural` (`src/i18n/fill.ts`) and links or bold with `rich`. Wrap admin-typed English such as pack names in `<bdi>` or `dir="auto"`, or "60 capsules" shows as "capsules 60".
- The API answers in English. A new or reworded message a shopper can see needs its Arabic in `problems.known` (`shop.ar.ts`), or they see "something went wrong". A message inside an answer, not thrown, also needs `inPageLanguage()`.
- Still English on the Arabic site: product names and details, category and state names, emails, invoices, what staff write to a customer.
- An article is on the Arabic site once `title_ar` and `body_ar` are filled in. Arabic health text needs a doctor's review before it is published.

### 2. Admin Authentication & ESLint Rule
- `src/app/admin/(panel)/layout.tsx` intentionally stays static so segment `loading.tsx` boundaries render immediately.
- **Every `src/app/admin/(panel)/**/page.tsx` must begin with `await requireUser()`** as its first statement. This is enforced at lint time by `admin-guard/page-checks-session` in `eslint.config.mjs`.
- Use `requireOwner()` instead wherever staff accounts have no business: everything but orders and one's own profile.
- Every admin Server Action (`src/app/admin/(panel)/actions.ts`, `src/data/blog.ts` writes) must also call `await requireUser()` (or `getCurrentUser()` where pre-password-change is handled, as in `auth-actions.ts`).
- Never skip `src/lib/auth.ts` checks by relying on `src/proxy.ts`; the proxy only validates cookie shape.
- Report auth/form outcomes via fixed query codes (`?error=…`, `?done=1`) mapped in `src/app/admin/messages.ts` or `src/app/admin/(panel)/fields.tsx`—never reflect user input into URLs or UI text.

### 3. Database & Soft Deletes
- Write all queries with `postgres` tagged templates (`db()\`...\``); never interpolate raw strings into SQL.
- All tables live in the private `easytive` schema with RLS enabled and no `anon`/`authenticated`/`public` grants. New migrations must preserve this lockdown (`enable row level security` + `revoke all`).
- **Soft-delete only**: Operational tables use `is_active boolean not null default true`. Never hard-delete rows; set `is_active = false` and always include `is_active` in `WHERE` clauses and partial indexes.
- Add schema changes as new sequential files in `db/migrations/` (never edit already-applied migrations).

### 4. Media & Storage
- Storage is private. Uploaded objects use keys of the form `uploads/<year>/<uuid>.<ext>` (`src/lib/media-path.ts`) and are served exclusively via `/media/[...key]` with `Range` (`206`) pass-through and immutable 1-year caching.
- `uploadImage` (`src/lib/media.ts`) enforces `<= 4 MB` (`serverActions.bodySizeLimit` is `5mb`), sniffs magic bytes (JPEG, PNG, WebP, AVIF), and re-encodes with `sharp` to strip EXIF/GPS/XMP metadata.
- `next/image` uses a custom loader (`src/lib/image-loader.ts`): photos are resized by `/media/<key>?w=<width>` (widths in `src/lib/media-path.ts`) and cached by nginx (`deploy/nginx/easytive.conf`). A new `/media` query parameter must also be added to that file's cache key. Give images from `public/` the `unoptimized` prop.
- With `MEDIA_DIR` set (local development only), files are read from and saved to that folder instead of the bucket (`src/lib/media-local.ts`). Never set it on the server.
- Never overwrite or delete bucket objects on post edit/delete so soft-deleted posts remain restorable.

### 5. Security Headers & CSP
- `next.config.ts` applies a strict CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`). If adding third-party scripts, images, fonts, or API calls (`connect-src`), update the CSP intentionally.
- Never read or expose secrets from `.env`. Keep `src/lib/password.ts` free of app/Next.js imports so `scripts/admin-user.mjs` can import it directly.

### 6. Store API (`server/`)
- **Local databases only.** `assertLocalDatabase` refuses anything but `easytive_dev` / `easytive_test` on this machine. Call it in any new entry point (seed, worker). Never loosen it before Phase 7.
- The store is off unless `SHOP_ENABLED=true` (`src/lib/shop.ts`). With it off, the public site must not change. With it on, `/api/v1/*` is forwarded to the API.
- Write every route with `endpoint({ params, query, body }, handler)` (`src/middleware/validate.ts`). It rejects unknown top-level fields; use `z.strictObject` for nested ones.
- Throw `ApiError(status, code, message)` for errors the visitor should see. Anything else is logged and returned as a plain 500.
- Products reach the site through `src/data/shop.ts` (cached, tag `catalogue`; never cache what a visitor typed) and the admin through `src/data/shop-admin.ts` (session token as Bearer). Any change to products or stock must call `updateTag("catalogue")`.
- Store pages live in `src/app/(site)/[lang]/(store)`, in both languages; add each new address to `STORE_PAGES` in `src/lib/shop.ts`. Browser code reads the bag, account and saved products with `useShop()` (`src/lib/shop-client.ts`).
- Shopper routes go on the `shop` router in `server/src/app.ts` (refuses requests from other websites, reads the cookies). Use `customerOf(res)` where an account is needed. Emails land in `server/.outbox/`.
- Money is whole paise. Totals come from `quote` / `placeOrder` in `server/src/modules/checkout`; the browser's figure is only compared, never charged.
- Only `settle()` (`server/src/modules/orders/settle.ts`) may mark an online order paid, and only with a payment fetched from Razorpay or in a signed webhook. Change stock, status and coupons through `holds.ts`; lock in the order cart, order, packs, coupon.
- API routes under `/admin` are for owners unless `staffLimits` (`src/middleware/admin-session.ts`) names them.
- Search, filter, sort and page every list in the database, never in the browser, in the shop and the admin: `pageNumber` (`src/middleware/validate.ts`), `pageOf` (`src/shared/pages.ts`) and an order with no ties in the API, `<Pager>` (`src/app/admin/(panel)/pager.tsx`) on the page. Row buttons are icons with a tooltip: `RowLink` and `RowButton` (`row-action.tsx`). Give every `<td>` in a `pa-table` a `data-label`: narrow screens show rows as cards. Make field ids with `useId`; Next.js keeps the last page hidden with its own.
- Staff move orders through `takeStep` and return money through `sendRefunds` (`server/src/modules/orders/steps.ts`). For "a live order" use `STANDING` (`holds.ts`), never `status === "confirmed"`, which now means "not packed yet".
- Tell customers something about an order with `queue()` (`server/src/modules/orders/queue.ts`), inside the transaction that makes the change; `messages.ts` sends it and retries. Words are in `emails.ts`. Never put staff's reason for cancelling or returning in them.
- A refund the bank sent back is `refund_failed`, and is never asked for again by code: an owner marks it as paid back.
- Razorpay is test mode only: `env.ts` refuses live keys. Razorpay's script is allowed on `/checkout` and `/ar/checkout` alone (`next.config.ts`), so link there with a plain `<a href>`, never `<Link>`.
- An order opens with its account or the `X-Order-Key` header. Never put the key in a path or query.
- Every store page needs its own `if (!SHOP_ENABLED) notFound()`; the layout's check alone still lets the build call the API.
- Prisma owns the `shop` schema only; `easytive` stays under `db/migrations`. Each new table needs `@@schema("shop")`, `is_active`, and `ENABLE ROW LEVEL SECURITY` added to its migration by hand (`test/database.test.ts` fails otherwise).
- Keep `prisma`, `@prisma/client` and `@prisma/adapter-pg` on the same exact 7.10.x version; npm's `latest` tags mix 7 and 8.

## Store: still open (2 January 2027)

Phases 2, 3 and 4 are built. These are left; remove a line once it is done.

**Phase 2 (bag, saved products, accounts)**
- The limit on wrong sign-in tries is kept in memory, so it resets when the API restarts. Fine with one API process; several would need a shared store.

**Phase 3 (checkout and payment)**
- Razorpay webhooks are tested only with messages we sign ourselves, because Razorpay can't reach this computer. The real test needs a public address: ask the user before opening one. The webhook needs the events `payment.captured`, `order.paid`, `payment.failed` and `refund.failed`.
- Invoices are samples until the client gives company details, GSTIN, HSN codes and GST rates.
- The client's accountant must confirm the tax on delivery and the invoice layout.
- Payments are in test mode. Going live needs the client's own Razorpay business account.

**Phase 4 (orders and admin)**
- The accountant must say whether cancelled and returned orders need a credit note. If so, it has to be built.
- The return rules in Shop settings are placeholders until the client confirms them.

**Arabic**
- An Arabic speaker must review `src/i18n/shop.ar.ts`, and a doctor its health wording (the home page questions, the supplement note).
- The client must say whether products, emails and invoices need Arabic too. Products would need new columns and admin fields.
- The store delivers in India only, in rupees. The client must say what visitors of easytive.ae should see.

**Launch (Phase 7)**
- The API's limits by visitor address trust `X-Forwarded-For` from the proxy on its own machine. The server in front must replace that header, not add to it, or visitors can fake their address. If the site and API end up on different machines, change `trust proxy` in `server/src/app.ts` too.

**Phase 5 (shipping and messages): on hold until the client sends their details**

Part 1 is built: order emails, the message log, "Track my order", refunds the bank sends back. Left:
- **Real emails.** Now only saved as files in `server/.outbox/`. Needs: the sender address, access to the domain's DNS, and a choice of email service.
- **Shiprocket:** PIN check, sending orders, courier and tracking number, label, manifest, pickup, live tracking, failed delivery, return pickup. Needs: the client's account with KYC done, then an API user. Until then staff type the courier and tracking number by hand.
- **WhatsApp:** order messages, customer consent, confirming or cancelling cash orders, auto-reply, email as the fallback. Needs: a Meta Business account, a phone number, approved templates. Use `shop.message_log` (`channel`).
- **A public address** for messages from Shiprocket, WhatsApp and Razorpay (`refund.failed` is tested only with ones we sign ourselves). Ask the user before opening one.
- **The client's word** on the "Track my order" page (`/track`), ordering without an account, and whether to offer cash on delivery.
- Done when one test order goes from payment to label to delivered, with its messages logged.
