# Phase 1: Catalogue and shop pages, implementation plan

**Goal:** a product added in admin appears in the shop; a sold-out one is shown as sold out and cannot be ordered.
**Spec:** `docs/ecommerce-development-plan.md` sections 2, 4, 5, 6 (Phase 1) and 7.

## Decisions

- Next.js server code calls the API; the browser never calls admin endpoints. The admin session token goes in an `Authorization: Bearer` header, so a forged cross-site request cannot use it. The API checks it against `easytive.admin_sessions` itself.
- Public responses say `in_stock`, `low` or `sold_out`, never the count.
- The whole range is one cached response. Category, search and sort run on the server in `src/lib/catalogue.ts` (a handful of products does not need database search).
- Stock changes only through a movement (reason, note, who), in one transaction that cannot go below zero.
- A product's address is set once, from its first name, so links survive a rename.
- GST, HSN and FSSAI fields are empty until supplied; no default rate. Doses not supplied are left out, not guessed.
- Homepage sections restored: products, statement, moments, FAQ (safety answers only). Left out: reviews, press, doctors, creators, "12K+ customers", old-range steps, delivery promises.
- "Add to bag" arrives with the bag in Phase 2.

## Tasks

- [x] 1. Schema: category, product, product_variant, product_image, stock_movement, with checks, indexes, RLS.
- [x] 2. API: `GET /products`, `GET /products/:slug`; admin session check; admin products, images, stock.
- [x] 3. Seed: five marked sample products, guarded, safe to run again.
- [x] 4. Site data layer: `src/data/shop.ts`, `src/lib/catalogue.ts`, `src/lib/product-form.ts`.
- [x] 5. Shop page, product page, shop homepage, navigation, sitemap.
- [x] 6. Admin products and stock, low-stock alerts on the dashboard.
- [x] 7. Checks: tests, flag-off comparison, screenshots, docs.
