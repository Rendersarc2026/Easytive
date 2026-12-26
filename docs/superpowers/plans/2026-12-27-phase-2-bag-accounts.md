# Phase 2: Bag, wishlist and accounts, implementation plan

Spec: `docs/ecommerce-development-plan.md`, Phase 2. **Done when** a guest's bag survives a restart and merges correctly on sign-in.

## Decisions

- **One request per page:** `GET /me` gives `{ customer, cart, wishlist }`. Every change returns the part it changed.
- **Bag** lives in the database for guests too, found by a random token in an http-only cookie (90 days). A customer has one bag for good.
- **Quantities:** at most 10 of a pack, and never more than the stock. If stock falls later, the bag shows the lower number and says so. Sold-out lines stay visible and are left out of the total.
- **Merge on sign-in:** quantities are added together, up to 10. The guest bag is closed in the same transaction, so it cannot be merged twice.
- **Wishlist:** guests' is in the browser (localStorage); on sign-in it is added to the account's.
- **Sign-up and reset** both email a one-use link; the password is chosen there. An address is therefore proven before an account exists, nobody can pre-register someone else's address, and the replies are the same whether or not an account exists.
- **Sessions:** random token, stored hashed, http-only cookie; 30 days idle, 180 days at most. A new password ends every other session.
- **Forged requests:** cookies are SameSite=Lax, and changes from another website are refused by `Sec-Fetch-Site` (or `Origin` in old browsers).
- **Email** goes to files in `server/.outbox/` until a sender is chosen (Phase 5).
- **Free delivery** from Rs. 999 (client's rule), kept in `store_setting`.

## Tasks

- [x] 1. Tables: customer, customer_session, email_link, address, cart, cart_item, wishlist_item.
- [x] 2. API: `/me`, `/cart`, `/wishlist`, `/auth`, `/account`, `/addresses`, with tests written first.
- [x] 3. Site: shop state, bag link in the header, add to bag, `/bag`, saved products, `/account`, `/account/password`.
- [x] 4. Checks: tests, shop-off comparison, browser run with a restart in the middle, docs.
