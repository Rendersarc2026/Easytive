# Arabic Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Serve the public site in English and Arabic from one app, English by default on easytive.com and Arabic by default on easytive.ae.

**Architecture:** Public pages move under a root layout at `src/app/(site)/[lang]`; the admin gets its own root layout. `src/proxy.ts` picks the language from path, cookie and host, using a pure function. Text comes from typed dictionaries; server components read the language with `next/root-params`.

**Tech Stack:** Next.js 16.4.6 (App Router, Cache Components), React 19, Postgres, `node --test`.

**Spec:** docs/superpowers/specs/2026-12-28-arabic-site-design.md

## Global Constraints
- Read the matching guide in `node_modules/next/dist/docs/` before using a Next API.
- `npx tsc --noEmit && npm run lint` pass after every task. No new dependencies.
- English URLs, copy and metadata are unchanged (except the privacy policy's cookie line).
- Never use the production database or storage keys; `.env` here is local only and never committed.
- No push, merge or deploy.

## Review Focus
- Unknown address in either language: real 404 status, in that language (Task 2).
- `/enough`, `/arabic`, `/ar-foo`: not mistaken for a language prefix (Task 1).
- Load-more on the Arabic journal returns Arabic cards with `/ar` links (Task 4).
- Half-filled Arabic article (title, no text): stays hidden (Task 4).
- POST while the saved language differs: not redirected (Task 1).

### Task 1: Language routing
**Files:** Create `src/i18n/config.ts`, `src/i18n/routing.ts`, `src/i18n/routing.test.ts`; modify `src/proxy.ts`, `package.json` (`"test": "node --test 'src/**/*.test.ts'"`).

**Interfaces (produces):**
- `type Lang = "en" | "ar"`, `LANGS`, `isLang(v: unknown): v is Lang`, `LANG_COOKIE = "lang"`, `localePath(lang, path): string` ("/about" → "/about" | "/ar/about"; "/" → "/" | "/ar"), `stripLang(pathname): string`
- `routeFor({ pathname, host, cookie, method, arabicHost }): { type: "redirect"; path; save?: Lang } | { type: "next" }`. English addresses are mapped to `/en/…` by `rewrites()` in next.config.ts, not in the proxy: a proxy rewrite fails when the server listens on 127.0.0.1

- [x] Write tests: .com `/about` → next; .ae `/about` → redirect `/ar/about`; .ae + cookie en → next; .com + cookie ar `/` → redirect `/ar`; `/ar/about` → next on both hosts; `/en/about` → redirect `/about` saving en; `/enough` → next; POST `/journal` + cookie ar → next; host with port, `www.` and capitals still matches; junk cookie ignored.
- [x] Run `npm test`: fails. Implement. Run: passes. Commit.

### Task 2: Two root layouts, dictionaries and pages
**Files:** Create `src/app/(site)/[lang]/{layout,not-found}.tsx`, `[...missing]/page.tsx`, `src/i18n/{en,ar,index,server}.ts`, `src/components/HeaderBar.tsx`, `src/components/legal/*`; move public pages under `(site)/[lang]`; turn `src/app/admin/layout.tsx` into a root layout; delete `src/app/layout.tsx`, `src/app/not-found.tsx`.

**Interfaces (produces):** `getDict(lang): Dict`, `currentLang(): Promise<Lang>`, `langUrl(lang, path): string`, `alternates(lang, path, hasArabic = true)`. `<Header />`, `<Footer />`, `<HomeLink />` keep their current props and read the language themselves. `PostCard` takes `lang`.

- [x] Local `.env` + database `easytive_arabic` (posts copied from the local `easytive_dev`); capture the current English HTML text and metadata of every page as the baseline.
- [x] Move and translate. Build. English text and metadata equal the baseline; Arabic pages have `lang="ar" dir="rtl"`; unknown addresses return 404. Commit.

### Task 3: Right-to-left styles, Arabic font, language button
**Files:** Modify `src/app/site.css`, the site layout, `HeaderBar.tsx`.
- [x] Physical left/right → logical properties; Arabic: no letter spacing, no italics, looser heading lines, arrows mirrored.
- [x] Look at every page at 1440 and 390 px in both languages; no sideways scroll. Commit.

### Task 4: Arabic articles
**Files:** Create `db/migrations/0013_blog_arabic.sql`; modify `src/data/blog.ts`, journal pages, admin form and actions.
**Interfaces (produces):** `getPublicPage(lang, cursor, limit?)`, `getPostBySlug(lang, slug)`, `getPublishedSlugs(lang)`, `PublishedPost.hasArabic: boolean`, `BlogPost.ar: ArabicFields`.
- [x] Columns `title_ar, subtitle_ar, subtitle_note_ar, tag_ar, author_ar, author_qualifications_ar, author_registration_ar, body_ar, review_note_ar`, all `text not null default ''`.
- [x] Admin: a folded "Arabic version" section and an Arabic chip. Save, list, load-more, half-filled and untranslated cases checked in the browser. Commit.

### Task 5: Search engines, analytics, server file
**Files:** Modify `sitemap.ts`, `robots.ts`, `llms.txt`, `indexnow.ts`, `Analytics.tsx`, `deploy/nginx/`, `deploy/README.md`, `AGENTS.md`.
- [x] hreflang pairs point at each other; sitemap lists both languages; analytics counts both domains; nginx file for .ae (not installed). Final build, tests, both hosts checked. Commit.
