# Easytive store: development plan

26 December 2026 · branch `abin/ecommerce` · worktree `/home/abin/Desktop/work/Easytive-shop`
Status: **approved 26 December 2026. Phases 0 to 3 done, except receiving real Razorpay webhooks, which needs a public address.** Progress: [ecommerce-changelog.md](ecommerce-changelog.md)

Sources: `Easytive-Timeline.pdf` (16 Dec 2026), `Easytive Delay Tracker.xlsx`, design branch `abin/future-update`, the product image, and the code on `main`.

## 1. Goal

Turn the live pre-launch site into a store: browse, save, pay, track. Orders ship through Shiprocket; updates go out by email and WhatsApp. Scope is sections 1 to 5 of the timeline PDF. SMS, phone OTP, subscriptions, customer reviews, bundles, abandoned-cart messages, batch lookup and accounting sync are **out**; the PDF lists them as "later".

The live site and production database are not touched before Phase 7, and Phase 7 needs its own approval.

## 2. Findings

### 2.1 Design branch

- `abin/future-update` is an ancestor of `main` (0 commits ahead, 87 behind). Merging it does nothing. Its files must be restored by hand, and its CSS ported, because `site.css` has since been rewritten and has no shop styles left.
- It holds **one homepage**: hero, press bar, 4-product grid, how-it-works rail, doctors, creators, reviews, journal, FAQ, footer. "Add to bag" only raises a counter.
- **Not designed:** shop listing, product page, cart, wishlist, checkout, sign-in, account, order tracking, policies, every admin store screen. These will be built in the design's visual language and need review.
- Its copy promises things that are out of scope or undecided: subscriptions, bundles, batch lookup, "cash on delivery across India", free shipping above Rs. 999.
- Reviews ("12,400+"), press logos, doctors and dose claims are marked PLACEHOLDER in the code. They must not reach the live store.

### 2.2 Product image

1272 × 1236 lifestyle shot: five matte warm-grey jars on a lakeside breakfast table, daylight, muted palette. It fits the design's neutral theme.

| Jar | Ingredients on label | Descriptor | Pack |
| --- | --- | --- | --- |
| Kidney stone | Magnesium citrate, Phyllanthus, probiotic | Kidney and Urinary Support | 60 capsules |
| UTI | Cranberry, D-mannose, pro/prebiotic drink mix (word unclear) | Urinary Tract Support | 60 capsules |
| Uric Acid | Tart cherry, quercetin | Healthy Uric Acid Support | 60 capsules |
| Sleep (Nocturia) | Magnesium glycinate, melatonin | Night Rest Support | 60 capsules |
| Prostate | Pumpkin seed, beta-sitosterol, lycopene | Men's Prostate Support | 60 capsules |

1. **The range differs from the design.** The design sells Daily (Rs. 1,199), Flow (1,349), Comfort (899), Pro-Flora (1,249) and Hydrate+ (749). No name matches, and the image has no prices.
2. **The UTI label contradicts itself**: "drink mix" and "60 capsules".
3. **Three jars are named after a condition** (kidney stone, UTI, nocturia), and one after an organ (prostate). Kidney stones and prostate disorders are on the Schedule of the Drugs and Magic Remedies Act 1954, which restricts advertising. The site's own FAQ says the products do not treat disease. Changing names later means new labels, URLs, invoices and WhatsApp templates. Needs the regulatory adviser now.
4. **Melatonin:** sources conflict on whether FSSAI permits it in supplements. Unresolved; needs the adviser.
5. **Usable as a banner, not as product photos.** Each jar is about 160 px wide and the small label text is garbled, so it looks like a render. It is also soft for a full-width desktop hero. Needed: one clean photo per product, 2000 px or larger, plus final label artwork.

### 2.3 Timeline and tracker

As of 26 December: **12 delayed, 6 due by 29 December, 9 not due, 0 done.** The tracker assumes nothing was sent because the PDF boxes were blank, so confirm that with the client.

| Milestone | Planned | With today's 10-day slip |
| --- | --- | --- |
| Week 2: products, cart, wishlist on test site | 29 Dec 2026 | 8 Jan 2027 |
| Week 3: checkout and payment on test site | 5 Jan 2027 | 15 Jan 2027 |
| Week 4: full test order, earliest launch | 12 Jan 2027 | 22 Jan 2027 |
| Week 5: store live | 19 Jan 2027 | 29 Jan 2027 |
| Weeks 6–7: support ends | 2 Feb 2027 | 12 Feb 2027 |

The slip grows by a day for each day the "To start" items stay open.

| Late or due item | Blocks | Can we build without it? |
| --- | --- | --- |
| Product list, prices, SKU, HSN, GST, doses, photos | Real catalogue, correct invoices | Yes, with marked sample data |
| Decisions 1–3 (COD, shipping, returns) | Final rules | Yes, as admin settings |
| Razorpay account | Payment test on the real gateway | Partly: needs test keys to finish Phase 3 |
| Shiprocket account | Labels, AWB, tracking | Partly: needs API access to finish Phase 5 |
| Meta account, phone number, templates | WhatsApp messages | Partly: Meta approval is outside our control |
| OVHcloud, GoDaddy | Launch | Yes, until Phase 7 |
| FSSAI, GSTIN, policies, KYC | Opening the store | Yes, but launch cannot happen |

### 2.4 Production hazards

- Root `.env` in the main checkout points at the **production** Supabase database and storage. `npm run dev`, `db:migrate` or `admin:user` there acts on production.
- `scripts/*.mjs` load `.env` before `.env.local`, and the first value wins. A local override in `.env.local` therefore does **not** protect the scripts, though it does work for `next dev`.
- Pushing a branch may create a Vercel preview that uses production variables. Not verified (no Vercel or GitHub access here).
- Separate from this project: live `/privacy` and `/terms` show unfilled placeholders such as `[Registered company name]` and `[Grievance Officer name]`.

## 3. Approaches considered

| Approach | For | Against |
| --- | --- | --- |
| **A. Next.js site + Express API in one repo (recommended)** | Meets the Express/Prisma requirement; live pages and admin stay as they are; one origin, so no CORS and the strict CSP holds; both run on the one planned server | Two processes to run |
| B. Express in its own repo on `api.easytive.com` | Independent releases | CORS, cross-subdomain cookies, types drift between repos |
| C. Move everything, journal and admin included, to Express | One backend | Rewrites working live code for no customer benefit, and adds launch risk |

## 4. Architecture (approach A)

```
Browser ── /            → Next.js (pages, existing admin + journal)
        └─ /api/v1/*    → Next.js rewrite → Express API → Prisma → Postgres
Razorpay / Shiprocket / Meta webhooks ──→ Express API
                                           └─ worker: email, WhatsApp, Shiprocket, stock release
```

```
server/                 Express 5, TypeScript, own package.json
  prisma/               schema.prisma, migrations, seed
  src/config/           validated env + local-database guard
  src/middleware/       validate, session, admin session, rate limit, errors
  src/modules/<name>/   routes · schema (Zod) · service · tests
  src/providers/        payments, shipping, email, whatsapp (real + fake)
  src/worker.ts
src/app/(shop pages), src/app/admin/(panel)/(store screens)
```

- **Validation: Zod 4** (over Yup, for TypeScript inference). One middleware validates params, query and body on every route; unknown fields are rejected. Environment and webhook payloads are validated too. Prices, totals and discounts are always computed on the server.
- **Prisma: pin 7.10.x for both CLI and client.** npm `latest` is currently 8.0.1 for `prisma` but 7.10.1 for `@prisma/client`, so an unpinned install mixes major versions. v8 is new and changes the client API.
- **Database:** Prisma owns a new `shop` schema only. The existing `easytive` schema stays under `db/migrations`, so Prisma can never alter journal or admin tables. Project rules carry over: soft delete with `is_active`, RLS on, no public grants.
- **Money** is integer paise. **Stock** is reserved with a conditional update inside a transaction, so two buyers cannot take the last jar.
- **Admin:** existing login and session are reused, and Express re-checks the session itself. `admin_users.role` was dropped in migration 0005, so staff permissions go in a new `shop` table without altering the live one.
- **Background work** is a timer in the API that looks for due work in the database. (First plan: `pg-boss`; look again in Phase 5.)
- **`SHOP_ENABLED`** is off by default. With it off, the site renders exactly as it does today.

**Main tables:** category, product, product_variant, product_image, stock_movement · customer, customer_session, address, wishlist_item · cart, cart_item, coupon, coupon_redemption · order, order_item, order_event, payment, refund, invoice, webhook_event · shipment, shipment_event, return_request · message_log, store_setting, staff_role.

## 5. Safety rules

1. Work only in the `Easytive-shop` worktree. Its `.env` files hold local settings only; never copy the main checkout's `.env` here.
2. The API, Prisma config and seed refuse to start unless the database host is local.
3. Local databases only: `easytive_dev` and `easytive_test`. Uploaded images go to a local folder, not the production bucket.
4. Fake providers by default; Razorpay in test mode only.
5. No push until Vercel previews are confirmed off, or confirmed not to use production data. No merge to `main` without approval.

## 6. Phases

Each phase ends with typecheck, lint, tests and production build passing, plus a demo for review.

### Phase 0: Foundation
Local databases with existing migrations applied; Express app with config guard, Zod middleware, error format, logging, security headers, rate limits, health check; Prisma set up; test runner; `/api/v1` rewrite; `SHOP_ENABLED`; `.env.example`.
**Done when:** site and API run locally, a remote database URL is refused by a test, and pages are unchanged with the flag off.

### Phase 1: Catalogue and shop pages *(timeline weeks 1–2)*
Product, variant, image and stock tables; marked sample data; restored homepage design without fake reviews, press or doctors; shop page (categories, sort, search); product page (packs, price, ingredients and doses, directions, warnings, FAQs, legal pack details, stock state); admin products and stock with low-stock alerts.
**Done when:** a product added in admin appears in the shop, and an out-of-stock one cannot be added.

### Phase 2: Cart, wishlist, accounts *(week 2)*
Guest cart kept between visits; free-shipping progress; wishlist on device or account; email sign-up, sign-in, verification and reset; guest cart and wishlist merge on sign-in; saved addresses.
**Done when:** a guest's cart survives a restart and merges correctly on sign-in.

### Phase 3: Checkout and payment *(week 3)*
Address and PIN check; shipping rules; coupons; Razorpay with server-side signature, amount and webhook checks; COD behind a setting; stock reservation and release; numbered GST invoice PDF (CGST+SGST or IGST by state). Admin: store settings (delivery, cash on delivery, returns, company details) and a view-only order list and order page. Design: `docs/superpowers/specs/2026-12-30-phase-3-checkout-design.md`.
**Done when:** success, failure, closed window, repeated webhook, tampered amount and last-item race all end in the right state.
**Needs:** Razorpay test keys.

### Phase 4: Orders and admin *(weeks 3–4)*
Moving orders through their states; admin search, more filters, invoices, cancel, refund; customer order history, reorder, cancellation and return requests; customers; coupons; sales overview and accountant export; staff permissions.
**Done 30 December.** Order states, cancel, refund, search and filters, customers, coupons, sales and accountant file, customer order history, order again, cancel and return requests, returns, Owner and Staff access.
**Done when:** an order can be run from paid to refunded in admin, and restricted staff are blocked by the API, not only the screen.

### Phase 5: Shipping and messages *(weeks 3–4)*
Shiprocket: PIN check, order push, courier and AWB, label, manifest, pickup, tracking webhooks, failed delivery, return pickup. Email at each step. WhatsApp Cloud API: templates, consent, COD confirm/cancel, delivery log, auto-reply, email fallback.
**Part 1 done 2 January 2027:** emails at each step, the message log, "Track my order", refunds the bank sends back. Design: `docs/superpowers/specs/2027-01-02-phase-5-order-messages-design.md`.
**Done when:** one test order goes from payment to label to delivered with messages logged.
**Needs:** Shiprocket API access, email sender, Meta account, number, approved templates.

### Phase 6: Hardening and content *(weeks 4–5)*
Phone and desktop browser tests; accessibility, speed and security review; load test on checkout; final content and policies; client review changes; team guide.
**Done when:** the client's approver signs off and no sample content remains.

### Phase 7: Launch *(week 5; separate written approval)*
Server setup, backups and monitoring; rehearsed copy of the live database and images to the new server, with row and file counts compared; live keys; domain switch; one real order and refund; rollback to Vercel kept ready. Then two weeks of support.

**Order change from the PDF:** it moves the live site to the new server in week 1. This plan moves that to Phase 7, because it touches the live site and OVHcloud access has not arrived.

## 7. Assumptions until answered

| Topic | Built as | Who decides |
| --- | --- | --- |
| Products | The five jars in the image, sample prices, marked as samples (confirmed 26 December) | Client, for real names and prices |
| Cash on delivery | Built, switched **off**; fee and limit are settings | Client |
| Shipping | India only; free above Rs. 999; charge below that is a setting | Client |
| Returns | Window, opened-pack rule and return cost are settings | Client |
| GST and HSN | Required per product; no default rate; seller state Kerala | Accountant |
| Sign-in | Email and password | You |
| Health claims, doctors, reviews, press | Hidden until verified | Client and adviser |

## 8. Main risks

| Risk | Response |
| --- | --- |
| Product names or melatonin rejected by the adviser | Ask now; names are data, not code |
| Meta or Razorpay approval is late | Launch on email only if Meta is late; Razorpay blocks launch |
| Undesigned pages draw late changes | Review each at the end of its phase, not in week 5 |
| Late client items move launch | Update the tracker weekly; send the open list now |
