# Easytive store: change log

A running record of what changed, why, and what is still open. Newest entry first.
Full plan: [ecommerce-development-plan.md](ecommerce-development-plan.md)

Add an entry at the end of each phase, and whenever a decision changes the plan:
date, what changed, why, how it was checked, what is open.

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
