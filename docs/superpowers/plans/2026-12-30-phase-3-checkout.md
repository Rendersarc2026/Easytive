# Phase 3: Checkout and payment, implementation plan

> Built in one session with superpowers:executing-plans. Tests first in each task.

**Goal:** a guest or customer can pay for their bag in Razorpay test mode, and the admin can see the order.
**Spec:** `docs/superpowers/specs/2026-12-30-phase-3-checkout-design.md`
**New dependency:** `pdfkit` (invoice PDF) in `server/`.

## Constraints

Local databases only. Money in whole paise. New tables: `@@schema("shop")`, `is_active`, row level security. `endpoint()` on every route. `updateTag("catalogue")` is not reachable from the API, so stock taken by an order shows on cached shop pages within the hour; the bag and checkout are always exact. Shop off: no visible change.

## Review focus (each has a test in the task named)

1. The same order paid twice, or confirmed by browser, webhook and sweep at once: one confirmation, one invoice (3).
2. Closing the window while holding the last item: the shopper's own bag must not say sold out (2).
3. Razorpay down when placing or sweeping an order: no lost stock, no order let go that was paid (2, 3).
4. Payment for another order, or a smaller amount, sent with a valid signature: refused (3).
5. Signing in between placing and paying: the bag still empties (3).

## Tasks

- [ ] 1. **Money rules and tables.** `modules/checkout/totals.ts` (`shareDiscount`, `couponDiscount`, `totals`), `modules/invoices/tax.ts` (`splitTax`, `financialYear`, `invoiceNumber`), `shared/pincodes.ts` (`pinMatchesState`), settings groups `delivery`, `cod`, `returns`, `seller`. Tables: `order`, `order_item`, `order_event`, `payment`, `webhook_event`, `coupon`, `coupon_redemption`, `invoice`.
- [ ] 2. **Placing an order.** `POST /checkout/quote`, `POST /checkout`; holds, reuse, coupons, cash on delivery; `providers/razorpay.ts`; own holds in `cart.service.ts`.
- [ ] 3. **Getting paid.** `settle()`, `POST /checkout/:id/confirm`, `POST /webhooks/razorpay`, `GET /orders/:id`, `sweep()` for holds, emails and old rows.
- [ ] 4. **Invoice PDF.** `GET /orders/:id/invoice.pdf`.
- [ ] 5. **Admin API and screens.** `/admin/settings`, `/admin/orders`.
- [ ] 6. **Store pages.** `/checkout`, `/order`, bag button, security policy for `/checkout`.
- [ ] 7. **Checks.** Real Razorpay test payments in a browser, shop-off build, security and code review, docs.
