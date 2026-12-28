# Easytive

Website for Easytive, a urinary wellness supplement brand. Next.js 16 (App Router, Cache Components), running on a DigitalOcean droplet behind nginx (see [deploy/README.md](deploy/README.md)). Data in Supabase Postgres, images and videos in a Supabase Storage bucket.

`main` is the pre-launch site: video hero + newsletter footer, About, and the journal. The full shop site lives on the `abin/future-update` branch.

## Setup

```bash
npm install
# create .env with the variables below
npm run db:migrate
npm run admin:user -- you@example.com   # prints a temporary password
npm run dev
```

`.env` (the server has its own, see [deploy/README.md](deploy/README.md)):

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Supabase transaction pooler (port 6543), used by the app |
| `DATABASE_URL_SESSION` | Session pooler (port 5432), used by migrations and scripts |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET` | Storage bucket over its S3 API |
| `CRON_SECRET` | Bearer token for the daily `/api/cron/db-ping` |
| `SITE_URL` | Public address for canonical links, sitemap and share cards: `https://www.easytive.com` on the server. Optional locally (defaults to `http://localhost:3000`). Read at build time |
| `SITE_URL_AE` | Optional. Address of the Arabic-first domain, `https://www.easytive.ae`: visitors there get Arabic by default, and search engines are told the Arabic pages live there. Read at build time |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Optional. `content` value of the Search Console / Bing Webmaster Tools HTML-tag verification |
| `INDEXNOW_KEY` | Optional. 8–128 letters, digits or dashes (e.g. `openssl rand -hex 16`). Journal saves are then pushed to Bing and other IndexNow engines; the key is served at `/indexnow-key.txt` |
| `NEXT_PUBLIC_GA_ID` | Optional. Google Analytics 4 Measurement ID (`G-…`). Loads GA on public pages only (never `/admin`); read at build time, so redeploy after changing it |
| `NEXT_PUBLIC_CLARITY_ID` | Optional. Microsoft Clarity project ID (from `clarity.microsoft.com/projects/view/<id>`). Session recordings and heatmaps on public pages only; read at build time |

## Where things are

- `src/app` – pages. Public: `/`, `/about`, `/journal`, `/journal/[slug]` (old `/blog` URLs redirect). Admin: `/admin` (journal posts, profile).
- `src/data/site.ts` – default copy, nav, hero video paths. `store.ts` – About page content (saved overrides over the defaults). `blog.ts` – blog posts.
- `src/app/site.css` – public site styles. `src/app/admin/admin.css` – admin styles.
- `src/app/media/[...key]` – serves bucket files at `/media/uploads/…`.
- `deploy` – nginx, systemd and the deploy script for the server.
- `db/migrations` – SQL migrations, applied in order by `npm run db:migrate`.

## Scripts

- `npm run admin:user -- <email>` – create an admin, or reset one's password.
- `npm run admin:unblock [-- <email or IP>]` – list sign-in lockouts, or clear one.
- `node scripts/upload-media.mjs <file>…` – upload files (e.g. hero videos) to the bucket and print their `/media` paths.
