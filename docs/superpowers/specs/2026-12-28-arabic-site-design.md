# Arabic site (easytive.ae): design

Approved in conversation on 2026-12-28.

## Why
The client bought easytive.ae for the UAE and wants the site in Arabic there. One codebase, one server, one database.

## What it does
- easytive.com opens in English, easytive.ae opens in Arabic.
- A header button (العربية / English), on phones too, switches language. The visitor stays on the same page and the same domain, and the choice is remembered.
- Arabic pages are right to left, with an Arabic font.
- Journal articles have Arabic fields in the admin. An article without Arabic is not listed in Arabic.
- Google is told which address is the main one per language: English on .com, Arabic on .ae.

## Not in scope
Shop or AED prices, an Arabic admin, translated hero video (its headline is inside the video), machine translation of articles. The setup must leave room for a UAE shop.

## Constraints
- English pages on .com keep their addresses, text and search tags.
- Nothing is pushed, deployed or run against the production database without the user's OK.
- Arabic text is a first draft: an Arabic speaker checks all of it, and a doctor checks health articles, before it is public.

## Approaches
1. **Same addresses on both domains, language in the path (chosen).** English at `/about`, Arabic at `/ar/about`. .ae sends a first-time visitor to `/ar`. Two prerendered versions, one set of links. Cost: .ae addresses show `/ar`.
2. Each domain's own language without a prefix (`.ae/about` is Arabic). Neater .ae addresses, but every page exists in four versions with different links.
3. A second copy of the site for .ae. Simple to start, but every change is made twice, and 961 MB of memory is tight for two servers.

Language text lives in dictionary files, as the Next.js guide recommends; no extra library.

## How the language is chosen
For a public page: `/ar/...` is always Arabic. Without the prefix, the saved choice (cookie `lang`) decides, else the domain's default. If that gives Arabic, redirect (307) to `/ar/...`. `/en/...` saves English and redirects to the address without the prefix; the English button links there, so it also works without JavaScript.

## Builder's calls
- `SITE_URL_AE` (e.g. `https://www.easytive.ae`) turns the .ae side on. Unset, Arabic's main address is `SITE_URL/ar`.
- An untranslated article opened directly in Arabic shows a short "not in Arabic yet" page with a link to the English one, not indexed.
- Arabic articles keep the English slug. Blank Arabic doctor name or credentials fall back to the English.
- Western digits (12 أكتوبر 2026), as is common in the UAE.
- The privacy policy mentions the language cookie.
