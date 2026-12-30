# Phase 3: Checkout and payment, design

Approved 30 December 2026, with the store settings and order screens moved in from Phase 4.

**Why:** shoppers can fill a bag but not buy. **Done when** success, failure, closed window, repeated webhook, tampered amount and last-item race all end in the right state.

**Not in this phase:** cancelling, refunding and moving orders along, coupon and customer screens (Phase 4); real email, couriers and WhatsApp (Phase 5).

## Approaches

| Payment page | For | Against |
| --- | --- | --- |
| **Razorpay pop-up on our page (chosen)** | Shopper stays on the site; bag and form are still there if they close it | Needs a looser security policy on `/checkout` |
| Razorpay's hosted page | No policy change | Shopper leaves; coming back after closing the tab is lost |

| Background work | For | Against |
| --- | --- | --- |
| **A timer inside the API that looks for work in the database (chosen)** | No new process, table or dependency; missed work is simply found next time | Checks every 30 seconds, not instantly |
| `pg-boss` queue (first plan) | Retries and schedules built in | A third thing to run, for three small jobs. Look again in Phase 5 |

## How it works

1. **Bag → `/checkout`**, for guests and customers. The API works out every amount. The page sends the total it showed; if the API's differs, nothing is ordered and the new total is shown.
2. **Placing an order** takes the stock out in one transaction and holds it 15 minutes. Pressing Pay again with nothing changed reuses the same order; with something changed, the old hold is let go first. A shopper's own hold never makes their bag look sold out.
3. **Paying** opens Razorpay. The order is paid only when the signature is right **and** Razorpay itself says that payment is captured, for this order, for this amount, in INR.
4. **Three ways to learn of a payment**, all ending in the same function, which works once: the browser's return, the webhook, and asking Razorpay before a hold is let go.
5. **Hold runs out:** stock and coupon go back, the bag stays. If money arrives afterwards, the order is confirmed if the stock is still there; otherwise it is marked *refund due* for the admin.
6. **Confirmed:** the bag is emptied of what was bought, an invoice number is given, and a confirmation email is saved (sent from Phase 5).

## Rules

- **Money** is whole paise. A discount is shared over the lines so they add up exactly. Free delivery is judged on the subtotal before a coupon, as the bag promises.
- **Coupons:** percent or fixed, minimum order, cap, dates, total limit, limit per email address. One per order.
- **Cash on delivery:** built, off. Fee and highest order value are settings.
- **PIN code:** six digits, matching the chosen state (it decides the tax), and not in the "we don't deliver" list.
- **Address in English letters**, for courier labels and the invoice.
- **Invoice:** prices include GST. Seller's state: CGST + SGST; any other: IGST. Numbers run without gaps per financial year. Until seller details, HSN and GST are complete and no line is a sample product, it is marked SAMPLE and numbered in a separate series.
- **Seeing an order** needs its key (in the link after `#`, so never sent to a server log) or the account that placed it.
- **Test keys only:** the API refuses to start with a Razorpay key that is not `rzp_test_`.

## Admin

- **Settings:** delivery charge, free from, PIN codes not served; cash on delivery; returns; company details for invoices.
- **Orders:** newest first, by status, with those needing a refund called out. Order page: items, totals, address, payment, history, invoice PDF. View only until Phase 4.

## My calls, to correct if wrong

- Delivery below Rs. 999 costs **Rs. 49** until the client answers.
- Delivery and cash-on-delivery fees are taxed at the highest GST rate in the order. The accountant should confirm.
- Order numbers look like ET10001, invoices like ET/26-27/00001.
