# Easytive store: change log

A running record of what changed, why, and what is still open. Newest entry first.
Full plan: [ecommerce-development-plan.md](ecommerce-development-plan.md)

Add an entry at the end of each phase, and whenever a decision changes the plan:
date, what changed, why, how it was checked, what is open.

## 2 January 2027: Arabic

The Arabic site (branch `abin/arabic`, live since 29 December) is merged in, with its server setup in `deploy/`. The store now works in both languages.

**New**
- All store pages exist in Arabic under `/ar`: shop, product, bag, saved, account, checkout, order, tracking, and the store's part of the home page. They run right to left. Switching language keeps the page, the search and the order.
- Text is in `src/i18n/shop.en.ts` and `shop.ar.ts`. The API still answers in English; the page looks its messages up in Arabic.
- Checkout in Arabic says we deliver in India only and that the address must be in English letters, which the courier needs.

**Changed**
- Store pages moved to `src/app/(site)/[lang]/(store)`. `/ar/checkout` may run Razorpay's script, as `/checkout` does. Visitor analytics also stay off `/track`.
- The admin stays in English. It gains the folded "Arabic version" of an article, where Arabic articles are written.
- Migration `0013_blog_arabic.sql` must be run on each local database (`npm run db:migrate`).

**Still English:** product names and details, categories, states, emails, invoices, Razorpay's window.

**Open:** an Arabic speaker's review of the wording; a doctor's for the health text; the client's word on Arabic products and emails, and on visitors of easytive.ae, as the store delivers only in India.

## 2 January 2027: order emails, message log, "Track my order" (Phase 5, part 1)

Built without waiting for the client. Emails are still files in `server/.outbox/`. Design: `docs/superpowers/specs/2027-01-02-phase-5-order-messages-design.md`.

**New**
- Customers get an email when an order is shipped, delivered, cancelled, returned or refunded, and when a request is answered. Each has the order's private link. None for "packed".
- Emails about a step wait 5 minutes, so one undone in time is never sent. Cancelling and refunding together is one email.
- Table `shop.message_log` (migration `order_messages`) is both the queue and the record, saved with the change itself. A failed email is tried 6 times over about 15 hours. The confirmation uses it too, in place of `order.emailed_at`.
- The admin's order page lists these emails. Owners can send one again.
- `/track`: a guest who lost the link gets it again by order number and email. The answer never tells whether the order exists.
- A refund the bank sends back (`refund.failed` from Razorpay) shows as owed again. An owner sends the money, then marks it. There is no retry: Razorpay's documents don't say it is safe.

**Decided:** no RabbitMQ or `pg-boss`. The reason staff type when cancelling stays private, as the form promises.

**Checked:** 250 API tests, 32 site tests, and a browser run on `easytive_test` at 320, 390 and 1280 px.

**Open:** a real sender address; a real `refund.failed` message (needs a public address); the client's word on `/track`.

## 31 December 2026: full check of phases 0 to 4 (bugs, security, phones)

**Bugs fixed**
- Text typed in a search before the page was ready was ignored (slow phones). Shop and admin.
- `/shop/UTI`, or any address no product could have, said the shop didn't load. It is now a normal "page doesn't exist".
- A PIN code typed as "682 001" was cut off and refused.
- Fields on different pages shared ids. Next.js keeps the last page hidden, so a label could point at a hidden box.

**Security**
- Text with a null character made the API answer 500. Every route now refuses it (`validate.ts`).
- The first version of that check could be made to send a 100 MB error answer to a 100 kB request. It now looks only at what the schema accepted, and an answer lists at most 50 mistakes.
- `npm audit` is clean in both packages: `semver`, `eslint` tools, and `effect` and `mysql2` (only used by Prisma's command line, pinned under `overrides` in `server/package.json`; remove them once Prisma 7 ships newer ones).
- Tried and refused: all 27 admin routes as a stranger, a customer and staff; another customer's address and orders; requests from other websites; invented prices and quantities; unsigned payment messages; a text file posing as a photo.

**Phones and tablets**
- Admin tables become cards when there is no room for columns (`@container` in `admin.css`, names from `data-label`). Status, amounts and buttons used to be off the side of the screen.
- Row buttons show their words on touch screens, which have no hover.
- At 320 px, checkout, admin sign-in and the product page's photo form no longer run off the side.

**Checked** on a 390 px touch screen: guest bag, sign-up, address, coupon, a Razorpay test payment (paid, failed, closed), invoice, cancel and return requests, packing to refund; and products, stock, photos, settings, staff, sales and journal. Every page also at 320 and 820 px. 240 API tests and 32 site tests.

**Not checked:** Razorpay's own webhooks (they need a public address), real phones, and Safari.

## 30 December 2026: icon buttons, and rows on every list

- The buttons in the admin's lists are icons, with a tooltip on hover or keyboard focus (`src/app/admin/tip.tsx`, `icons.tsx`, `row-action.tsx`). Staff and Journal use them too. New ones: See orders (Customers), Open in shop (Products), View order (Orders).
- Mark packed and Mark delivered now ask first: an icon is easier to click by mistake.
- The rows choice shows under every list, however short. The admin's Journal has numbered pages and the same choice instead of loading more while scrolling. The public Journal is unchanged.
- No actions on Sales and stock history: they are only records.

## 30 December 2026: buttons in the admin tables, and blocking customers

- **Customers:** Block and Unblock (owners only). A blocked person is signed out at once, can't sign in or set a new password, and can't place an order as a guest with that email. Orders they already have go on as before, refunds included. The message about it shows only after the right password.
- A block is on the email address (new table `shop.blocked_email`, migration `blocked_emails`), so it covers guests too. Someone who uses another address is not stopped.
- **Coupons:** Edit, and Switch on or off. **Products:** Edit, and Show or Hide. **Orders:** the next step. Packed and delivered are one click; shipping, cash on delivery, requests and refunds open the order.
- New API: `PUT /admin/customers/block`, `/admin/coupons/:id/on`, `/admin/products/:id/live`.

## 30 December 2026: rows on a page

- Under every admin table: a choice of 10, 20, 30, 40 or 50 rows, once there are more than 10. The choice is kept on that device (cookie `admin-rows`) for all the tables, and the row at the top stays on the page.
- The API takes `size` with `page`, and refuses any other number, so nobody can ask for everything at once.

## 30 December 2026: no page loads a full list

- **Shop:** search, category, sort and pages (12 products) are worked out by the database. `GET /api/v1/products` takes `q`, `category`, `sort`, `page`, or `slugs` for named products, and answers with small cards instead of full products. The server sends the first list with the page; after that the browser asks the API once for each search or choice. Searches are never kept in the site's cache, because visitors can type anything.
- **Saved:** asks only for the saved products, 12 at a time. **Home** and the product pages' build step use the first page of the shop. **Sitemap:** new `GET /api/v1/sitemap` with only addresses and dates. New `GET /api/v1/categories`.
- **Admin:** Orders and Customers search as you type, through the API; their Search buttons are gone. Staff is paged too.
- Checked with 1,000 temporary products: 12 cards and about 2 kB for each search, 3 to 4 ms in the database.
- Still reads everything, on purpose: the sitemap (addresses only) and the accountant's file.

## 30 December 2026: pages in the admin tables

- Orders, Customers, Products, Coupons, both Sales tables and each product's stock changes show 20 rows a page, with numbered links. The database picks the rows: the API answers `?page=` with one page plus `page`, `pages` and `total`. A page past the end gives the last one.
- `GET /admin/sales` takes `productsPage` and `daysPage`; `days` and `products` are now `{ rows, page, pages, total }`. New: `GET /admin/coupons/:id`, `GET /admin/categories`. `GET /admin/orders` no longer takes `before`.
- The product list also returns the ten emptiest packs and how many are low in all, so the dashboard no longer loads every product. Stock changes are no longer cut off at 50.
- Not paged: the public Journal (loads more from the server while scrolling) and the tables inside one order.

## 30 December 2026: shop search and sort without a button

- The "Show" button is gone. Search applies 0.3 seconds after typing stops (a debounce) or on Enter; sort and category apply at once. The address still holds the filters, so links and Back work.
- Without JavaScript, search needs Enter and sort only applies with it.
- New look: a round search box with an icon and a clear button, and the sort beside the product count.

## 30 December 2026: customers, sales, requests, returns and staff (Phase 4, last part)

**Added**
- `/admin/customers`: one line for each email address, accounts and guests, with orders and money spent.
- `/admin/sales`: totals by day and product for any period up to a year, and a CSV for the accountant with every invoice line, its HSN and its GST. Days are counted by the clock in India.
- Customers can ask to cancel (before it ships) or return (within the days in Shop settings) from their order page. Each can be asked once. Staff see a notice; an owner agrees or says no with a message. Shipping an order answers an open cancel request.
- Returns: an owner marks the order returned once the packs are back, chooses whether they go back into stock, and an online payment is refunded. Cash is sent back by hand, then marked as paid back.
- "Order again" on the order page.
- Two kinds of admin account. **Owner** does everything; **Staff** sees orders and marks them packed, shipped, delivered and cash received. The API refuses staff anything not on a short list, so a new route is for owners until someone decides otherwise. `/admin/staff` adds people, changes access, resets passwords and switches accounts off.

**Rules:** only whole orders are returned and refunded, delivery included. An owner can't change their own account, so one always remains. Existing accounts are owners.

**Not yet:** customers and staff get no email about a request or its answer (Phase 5). Sales leave out an order once it is cancelled or returned, even from an earlier month; the file marks it instead.

**Changed:** migrations `20261230114703_order_requests` (store) and `0014_admin_access.sql` (admin). `0013` is already taken on `main`. The site honours the new column whenever it exists, store on or off; without it every account is an owner. (The comment in `0014` says otherwise and is out of date.)

**Checked:** 222 API tests (13 new), 34 site tests (2 new), lint, typechecks, build with the shop off, and a browser run of every screen with two more real refunds in Razorpay's test mode.

## 30 December 2026: coupons and order search (Phase 4, second part)

**Added:** `/admin/coupons`: add a coupon (percentage or rupees, smallest order, largest discount, days, limits), change it, or switch it off. The list shows how often each was used and what it gave away; cancelled and unpaid orders don't count. A code can't be reused. Orders can be searched by number, name, email, phone or tracking number, together with the status filters.

**Fixed:** the home page showed "1 Insight" in development. Product data may now be reused by a visitor's browser for 5 minutes, not 1, which Next.js needs to show a page at once. The product page still asks for live stock, and checkout still checks the total. Admin fields side by side now stack on a phone.

**Checked:** 209 API tests (4 new), 32 site tests (4 new), lint, typechecks, build with the shop off, and a browser run of both screens and of every public page for the warning.

## 30 December 2026: order statuses, cancelling and refunds (Phase 4, first part)

**Added:** on an order's admin page, staff can mark it packed, shipped (courier and tracking number) and delivered, go back one step, or cancel it with a reason. Cancelling puts the stock back, frees the coupon and refunds an online payment through Razorpay. A refund that can't be sent stays due, with a button to try again. Cash on delivery asks whether the cash was received. The history shows who did each step. Customers see the status and tracking number on their order page and in their account.

**Rules:** steps can't be skipped, and an order can't be cancelled once shipped. Only whole payments are refunded. Cancelling does not make a credit note for the invoice: ask the accountant what is needed.

**Not yet:** Razorpay's message that a refund later failed is not read. Emails about each step come in Phase 5.

**Changed:** migration `20261230094753_order_steps`. The admin order page no longer runs off the side of a phone.

**Checked:** 205 API tests (9 new), lint, typechecks, build with the shop off, and a browser run with a real refund in Razorpay's test mode, asked for twice and sent once.

## 30 December 2026: orders on the account page

**Changed:** `/account` lists the customer's orders, newest first, each opening its own page (`GET /api/v1/orders`). Brought forward from Phase 4. Orders that were never paid for are left out; money to be refunded is shown. Orders placed as a guest are not listed: their email link still opens them.

**Fixed:** `/saved` showed "1 Issue" in development, because it waited for the products before showing anything.

**Checked:** 196 API tests (2 new), lint, typechecks, build with the shop off, and a browser run at desktop and phone width.

## 30 December 2026: Phase 3, checkout and payment

**Changed**
- `/checkout` for guests and customers: contact, address with PIN check, coupon, totals, payment. Razorpay's window opens on top of the page.
- `/order` shows the result, and is the page the confirmation email links to. The link holds the order's key after the `#`, so it never reaches a log.
- Placing an order holds its stock for 15 minutes. Unpaid orders are closed every half minute, after asking Razorpay once more whether they were paid.
- Cash on delivery works but is off. Coupons work; `TEST10` (10% off) is there to try. Their admin screen comes in Phase 4.
- Invoice PDF with CGST and SGST, or IGST, by state. It says SAMPLE until the company details, HSN codes and GST rates are filled in.
- Admin: Orders (list, order page, invoice) and Shop settings (delivery, cash on delivery, returns, company details).

**Decided**
- A payment that arrives late still completes the order if the stock is there, the coupon is within its limit and the order is under a day old. Otherwise it is marked "Refund due" in the admin. Until Phase 4 that refund is made in the Razorpay dashboard.
- Only `/checkout` may load Razorpay. Every other page keeps the strict policy, so links to checkout are full page loads.
- A timer inside the API does the background work instead of pg-boss. It finds work by looking in the database, so nothing is lost in a restart.
- Rs. 49 delivery below Rs. 999 is a stand-in until the client decides.

**Fixed**
- Times in the store's tables were saved 5½ hours out on this computer, because Prisma's adapter ignores the database's time zone. The API now connects in UTC. Local rows saved before this keep their old times.
- A tap on "Add to bag" before the page was ready could be lost. The button now waits.
- Analytics that had started on a public page kept running on the bag, account and order pages (since Phase 2). Those pages now load afresh without it. The order key is also taken out of the address as soon as the page opens. Checked on a build with stand-in analytics.

**Fixed after the code review**
- A bag cut down to the stock that is left can now be bought as shown.
- A chosen or typed address stays after a refused order.
- Closing the payment window no longer uses up a one-use coupon.
- Paying an order that a newer one replaced is marked for refund, instead of sending the goods twice.
- If the answer to an order gets lost, asking again finds that order. The page offers "Check my order".
- Too many wrong coupon codes from one address stop coupons there for 15 minutes, not the total.
- A confirmation email cut off by a restart is sent again after 10 minutes.
- Product pages ask for today's stock, and shop pages renew every minute.
- Also: company addresses on several lines in the PDF, codes typed with dashes, cash on delivery switched off mid-checkout, and Back after paying.

**Checked**
- API tests cover: success, failed payment, repeated webhook, forged signature, someone else's payment, wrong amount, ten shoppers after the last pack, double click, Razorpay down, late payment, coupon limits.
- In a browser with Razorpay's test mode: paid by card and by netbanking, a declined payment, a closed window, and a cash order at phone width.
- Shop off: `/checkout` and `/order` give the normal 404 page, and nothing on the public pages mentions them.

**Open**
- Razorpay's webhooks are tested only with messages we sign ourselves, because Razorpay cannot reach this computer.
- An accountant must confirm the tax on delivery (now the highest rate in the order) and the invoice layout.

## 30 December 2026: account page, icons and local emails

**Changed**
- `/account` is a profile page: initials, name and email, with links to saved products and the bag, on the left; name, password and addresses on the right. "Change password" emails the same one-use link as "Forgotten password?".
- Header: account, saved and bag are icons, with the number of items on the bag. The account icon is filled when signed in.
- Password boxes have an eye button inside them instead of a "Show password" link.
- In development the API's terminal prints each email, link included. Elsewhere it still logs only the file name.

**Fixed:** the page opened from an emailed link gave React a new answer on every check, which showed as "1 Issue" in development.

**Checked:** API and site tests, lint, typechecks, build with the shop off, and a browser run of name change, password change, the eye, bag count, sign out and phone width, with no browser errors.

## 27 December 2026: Phases 1 and 2 checked again

**Added:** the admin's product page lists recent stock changes, with the reason, note and who made them. They were saved before, but could not be seen.

**Fixed**
- If saved products could not be moved into a new account, the password page showed an error although the account was made. It now carries on, and the device keeps its copy.
- The home page, in development only, says so when the store API is not running.

**Changed:** `.env.development.local` (not in git) turns the shop on for `npm run dev` on this computer. Builds keep it off.

**Checked:** 116 API tests, 26 site tests, lint, typechecks, builds with the shop on and off. Browser run of search, sort, categories, forgotten password, falling stock, API failure, addresses, saved products and stock history. Automatic accessibility scan (WCAG 2.2 AA rules) of 9 pages found nothing; Phase 6 still needs a check by hand.

## 27 December 2026: Phase 2, bag, saved products and accounts

**Changed**
- Bag for guests and customers, kept in the database for 90 days after the last addition. At most 10 of a pack and never more than the stock. `/bag` shows progress to free delivery (from Rs. 999, a setting).
- Saved products at `/saved`: on the device for guests, in the account for customers.
- Accounts at `/account`: sign up, sign in, new password, name, saved addresses.
- On sign-in, a guest's bag and saved products are added to the account's.
- Account, Saved and Bag links in the header, only with the shop on.

**Decided**
- Signing up asks for an email address only; the password is chosen from the emailed link. So an address is always proven, and the site never reveals who has an account.
- Emails are written to `server/.outbox/` until a sender is chosen (Phase 5).
- Analytics and session recording do not start on account and bag pages.

**Checked**
- 114 API tests (37 new), 26 site tests, lint, both typechecks, builds with the shop on and off.
- Browser run on `easytive_test`: a guest's bag survived a restart of the API, the site and the browser, then merged on sign-in. Sign-up by link, used link, wrong password, bad PIN code, sign out and in, and phone width all behave.
- Shop off: same visible pages as before the store work; every store address gives the normal 404 page.

**Open**
- [ ] Checkout (Phase 3): the bag's button says "Checkout opens soon".
- [ ] Sign-in limits are counted in memory, so restarting the API resets them. Fine for one process; more than one needs a shared store.
- [ ] Old guest bags and used links are never cleared. Add a clean-up job with the Phase 3 worker.

## 27 December 2026: Phase 1, catalogue and shop pages

**Changed**
- API: products, packs, categories, photos and a stock history, with public read routes and admin routes. The admin's session is checked by the API on every call.
- Site, shop on: `/shop` with categories, search and sort; a page for each product; shop sections on the home page; "Shop" in the menu; real products in the sitemap.
- Admin: products, packs and prices, photos, stock changes with a reason, low-stock list, dashboard tile.
- Five sample products (`npm run api db:seed`; safe to run again). They carry a notice and are hidden from search engines.

**Checked**
- 77 API tests, 26 site tests, lint, both typechecks, and builds with the shop on and off.
- Shop off: about, contact, privacy, terms, admin sign-in, robots.txt and the `/shop` and API 404 pages have the same visible HTML as before the store work. The home page contains no shop content.
- Browser run of the admin on `easytive_test`: refused price keeps the typed text, create, stock in and out, second pack, photo, shop updated at once, delete, signed-out redirect, phone width. No browser errors.

**Found and fixed while checking**
- With the shop off, the build failed when the API was not running. It no longer asks the API.
- With the shop off, `/shop` gave an empty page until JavaScript ran. It now gives the normal 404 page.
- The stock form allowed "new stock received" on a removal. The reason now decides whether stock goes up or down.

**Different from the plan**
- Products without a photo show a drawn jar: the client's jar picture is not on this computer.
- The button says "Ordering opens soon" until the bag exists (Phase 2).
- The design's reviews, press names, doctors, customer numbers, doses and delivery promises are left out until Easytive confirms them.

**Open**
- [ ] From Easytive: product photos, final names and prices, doses, directions, HSN codes, GST rates, FSSAI licence and manufacturer. "Kidney Stone", "UTI" and "Prostate" name conditions; ask a food-law adviser before selling supplements under those names.
- [ ] With the shop on, the API must be running during `npm run build`.

## 26 December 2026: live content for local work

**Changed**
- `npm run import:live` copies the 17 journal articles, their photos and both hero videos from www.easytive.com into `easytive_dev` and `.local-media/` (27 MB, not in git). It reads public pages only and refuses a database that is not local.
- `MEDIA_DIR` setting: when set, photos and videos come from that folder, and admin uploads go there, instead of the storage bucket. Unset, as on the live site, nothing changes.

**Why:** the local site had no journal and no media, and must not use the production database or bucket.

**Checked:** all 17 articles render the same HTML as the live pages; 258 image addresses and both videos load; 10 new tests; lint, typecheck and build pass.

**Open**
- [ ] Live article "Can whey protein cause kidney stones?" names the author "Dr Pankaj Tripath"; the others say "Tripathi". Fix it in the live admin.

## 26 December 2026: Phase 0, foundation

**Decided:** plan approved; build with the five jars from the image and sample prices.

**Changed**
- `server/`: Express API with a local-database guard, Zod validation on every route, one error format, request logs without cookies or query strings, security headers, a rate limit (300 a minute per visitor) and `/api/v1/health`.
- Prisma 7.10.1 with a new `shop` schema and its first table, `store_setting` (store rules an admin can change).
- `SHOP_ENABLED` switch, off by default. When on, the site forwards `/api/v1/*` to the API.
- Existing 12 migrations applied to `easytive_dev` and `easytive_test`. Local `.env` files created (not in git), with `.env.example` for both apps.

**Checked**
- 40 API tests and 3 site tests; typecheck, lint and both production builds pass.
- Shop off: 12 addresses (9 public pages and files, admin sign-in, 2 not-found) saved before and after. Same size; the only difference is the ID Next.js gives each build.
- Shop on: health check, errors and validation work through the site.
- The API and the Prisma command line both refuse a remote database address (covered by tests).

**Different from the plan**
- The guard also checks the database name, because a tunnel can make a remote server look local.
- Prisma config always uses the `shop` schema, so a forgotten setting cannot create tables in `public`.
- No seed yet: there is nothing to seed until the Phase 1 product tables. It must call the same guard.

**Open**
- [ ] Phase 7: the web server must overwrite `X-Forwarded-For` with the visitor's address. Next.js passes on whatever it receives, so without this the rate limit can be dodged.
- [ ] Phase 7: replace the local-only guard on purpose, as part of the launch.
- [ ] `npm audit` lists 4 high alerts from `mysql2`, which comes with the Prisma command line. We use Postgres, so that code does not run. The offered fix is Prisma 8; check again when 7.x updates.

## 26 December 2026: Claude Code setup trimmed

**Changed:** unused plugins, skills and connectors switched off for the two Easytive folders only, in `.claude/settings.local.json` (kept out of git through `.git/info/exclude`). Nothing was uninstalled; other projects are unaffected.

**Checked:** `/context` at start-up went from 31.2k to 21.6k tokens, in both folders.

| Off | Why | Turn back on |
| --- | --- | --- |
| `chrome-devtools-mcp` | Playwright covers browser testing | Phase 6, for speed checks |
| `prisma` plugin | Never used; `npx prisma` does the job, and it can manage hosted databases, which we do not want | Not needed |
| `rea` server and skill | Reverse engineering, unrelated | Not needed |
| Canva, Google Drive, Slides, Claude Docs connectors | Not needed to build the store | If the client shares files there: remove `disableClaudeAiConnectors` |
| 13 claude.ai skills, 11 built-in ones hidden | Unrelated; the built-in ones still run when typed as `/name` | Edit `skillOverrides` |

**Skills by phase**

| Phase | Skills and tools |
| --- | --- |
| All | `superpowers` (writing-plans, test-driven-development, systematic-debugging, verification), `typescript-lsp`, `security-guidance` |
| 0, 3, 5 | `context7` for current Express, Prisma, Zod and Razorpay docs (needs sign-in through `/mcp`) |
| 0, 1 | `supabase-postgres-best-practices` for tables and indexes |
| 1–4 | `frontend-design`, `modern-web-guidance`, Playwright |
| Each phase end | `code-review`, `simplify`; `security-review` for phases 2, 3 and 6 |

## 26 December 2026: analysis and plan

**Changed**
- Created branch `abin/ecommerce` from `main` (`6be0e05`) in a separate folder, `/home/abin/Desktop/work/Easytive-shop`.
- Added the development plan and this change log.
- No product code, database or live site change. Nothing committed or pushed.

**Changes from the client's timeline PDF**

| PDF | Our plan | Why |
| --- | --- | --- |
| Live site moves to the new server in week 1 | Moves in Phase 7, with separate approval | It affects the live site, and OVHcloud access has not arrived |
| The three decisions are needed before work starts | Built as admin settings; cash on delivery is off | Late answers do not stop the build |
| Launch 19 January 2027 (week 5) | 29 January 2027 as of today | "To start" items are 10 days late; slips a day for each further day |

**Technical choices (proposed)**
- Express API in `server/`, in the same repo as the Next.js site.
- Prisma 7.10.x, same version for CLI and client. npm's `latest` tags do not match (8.0.1 and 7.10.1).
- Zod for validation, chosen over Yup for TypeScript support.
- Prisma manages a new `shop` schema only; the existing `easytive` tables are left alone.
- `SHOP_ENABLED` is off by default, so the site looks as it does today.

**Open**
- [x] Plan approval: 26 December 2026
- [ ] Final product range (building with the five jars and sample prices, decided 26 December): the image shows Kidney stone, UTI, Uric Acid, Sleep (Nocturia), Prostate; the design has Daily, Flow, Comfort, Pro-Flora, Hydrate+
- [ ] Real prices, and one clean photo per product
- [ ] UTI label says both "drink mix" and "60 capsules"
- [ ] Regulatory adviser to check condition-based names and melatonin before labels are printed
- [ ] Confirm with the client that the tracker is right to show nothing sent
- [ ] Check whether Vercel previews use production data; no push until then
- [ ] Live `/privacy` and `/terms` show unfilled text such as `[Registered company name]`
- [x] Local database login (below): done and checked 26 December 2026

**Local database setup** (run once; needs sudo; local only)

```bash
sudo -u postgres psql \
  -c "create role easytive_dev login createdb password 'easytive_dev'" \
  -c "create role anon nologin" \
  -c "create role authenticated nologin" \
  -c "create database easytive_dev owner easytive_dev" \
  -c "create database easytive_test owner easytive_dev"
```

`anon` and `authenticated` are Supabase roles that the existing migrations refer to.

**Never** run `npm run dev`, `db:migrate` or `admin:user` for store work in `/home/abin/Desktop/work/Easytive`: its `.env` points to production.

**Sources for the legal points** (secondary; the adviser should confirm)
- Restricted-advertising list: https://www.advocatekhoj.com/library/bareacts/drugsandmagicremedies/schedule.php
- Melatonin not permitted: https://regulyze.in/ingredients/melatonin/
- Melatonin permitted: https://blog.unboxhealth.in/melatonin-side-effects/
