# Running easytive.com on a DigitalOcean droplet

nginx (HTTPS, compression, photo and video cache) → Next.js on `127.0.0.1:3100`, kept running by systemd. The database and file storage stay on Supabase.

| File | Installed as |
| --- | --- |
| `nginx/easytive.conf` | `/etc/nginx/sites-available/easytive` |
| `nginx/easytive-tls.conf` | `/etc/nginx/snippets/easytive-tls.conf` |
| `nginx/00-default.conf` | `/etc/nginx/sites-available/00-default` |
| `systemd/easytive.service` | the app |
| `systemd/easytive-db-ping.{service,timer}` | daily database keep-alive and cleanup, 03:00 UTC |
| `systemd/easytive-warm-images.{service,timer}` | prepares every photo size in the nginx cache, every 15 minutes |
| `deploy.sh` | run in place, for every release |

Run one app process only (no cluster mode, no second droplet): saving a journal post clears the page cache of the process that handled it, and no other.

## 1. Droplet

Ubuntu 24.04, 2 GB of memory. Pick the region closest to the Supabase database, because every admin page waits on it. In the DigitalOcean firewall allow inbound 22, 80 and 443 only.

As root:

```bash
apt-get update && apt-get install -y nginx certbot git curl
curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && apt-get install -y nodejs
node -v   # must be 24.7 or newer

# Swap, so the build doesn't run out of memory
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

useradd --system --create-home --home-dir /srv/easytive --shell /bin/bash easytive
echo 'easytive ALL=(root) NOPASSWD: /usr/bin/systemctl restart easytive' > /etc/sudoers.d/easytive
chmod 440 /etc/sudoers.d/easytive && visudo -c
```

## 2. Code and settings

```bash
sudo -iu easytive
ssh-keygen -t ed25519 -N '' -f ~/.ssh/id_ed25519 && cat ~/.ssh/id_ed25519.pub
# GitHub → repository → Settings → Deploy keys: add that key, read-only
git clone git@github.com:Rendersarc2026/Easytive.git /srv/easytive/repo
```

Put the production settings in `/srv/easytive/repo/.env` (variables: see the main [README](../README.md)), including:

```
SITE_URL=https://www.easytive.com
```

Then `chmod 600 /srv/easytive/repo/.env`.

## 3. App

As root:

```bash
cd /srv/easytive/repo/deploy
cp systemd/* /etc/systemd/system/ && systemctl daemon-reload
systemctl enable easytive

sudo -iu easytive /srv/easytive/repo/deploy/deploy.sh

systemctl enable --now easytive-db-ping.timer
systemctl start easytive-db-ping && journalctl -u easytive-db-ping -n 5   # expect: 200 {"ok":true,…}
```

## 4. Certificate, before moving the domain

Browsers refuse easytive.com without a valid certificate (HSTS), so get one while the domain still points at the old host. certbot shows a TXT record for each name; add both at GoDaddy, wait until they resolve, then continue.

```bash
certbot certonly --manual --preferred-challenges dns --cert-name easytive.com \
  -d easytive.com -d www.easytive.com
```

## 5. nginx

```bash
cd /srv/easytive/repo/deploy
mkdir -p /var/cache/nginx /var/www/certbot
cp nginx/easytive.conf     /etc/nginx/sites-available/easytive
cp nginx/easytive-tls.conf /etc/nginx/snippets/easytive-tls.conf
cp nginx/easytive-app.conf /etc/nginx/snippets/easytive-app.conf
ln -s /etc/nginx/sites-available/easytive /etc/nginx/sites-enabled/

# Only if no other site on this droplet has a default_server:
cp nginx/00-default.conf /etc/nginx/sites-available/00-default
rm /etc/nginx/sites-enabled/default
ln -s /etc/nginx/sites-available/00-default /etc/nginx/sites-enabled/

nginx -t && systemctl reload nginx
```

Once the site answers on its own address (`SITE_URL`): `systemctl enable --now easytive-warm-images.timer`.

Test the droplet before touching DNS, from your own computer:

```bash
curl -I --resolve www.easytive.com:443:<droplet IP> https://www.easytive.com/journal   # 200, server: nginx
```

To click around, add `<droplet IP> www.easytive.com` to your computer's `/etc/hosts` for a while. Sign in to `/admin` and save a post with a photo.

## 6. Move the domain

At GoDaddy, an hour ahead, lower the TTL of the `@` and `www` records. Then:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `<droplet IP>` |
| A | `www` | `<droplet IP>` (delete the existing `www` CNAME first) |

Remove any AAAA records for the two names, unless the droplet has IPv6 and they point at it. Leave the old host running for a day or two, until its traffic stops.

When both names resolve to the droplet, switch the certificate to automatic renewal (the manual one can't renew itself):

```bash
certbot reconfigure --cert-name easytive.com --webroot -w /var/www/certbot \
  --deploy-hook 'systemctl reload nginx'
certbot renew --dry-run
```

## 7. Arabic site (easytive.ae)

The same app answers on both domains: easytive.com opens in English, easytive.ae in Arabic. Order matters:

1. As `easytive`, in `/srv/easytive/repo`: `git pull`, then `npm run db:migrate` (adds the Arabic article columns; the running release ignores them).
2. Add `SITE_URL_AE=https://www.easytive.ae` to `.env` and run `deploy.sh`. easytive.com now has the language button.
3. As root, with the easytive.ae certificate already in `/etc/letsencrypt/live/easytive.ae`:

```bash
cd /srv/easytive/repo/deploy
sed 's|live/easytive.com/|live/easytive.ae/|' nginx/easytive-tls.conf > /etc/nginx/snippets/easytive-ae-tls.conf
cp nginx/easytive-app.conf /etc/nginx/snippets/easytive-app.conf
cp nginx/easytive.conf     /etc/nginx/sites-available/easytive
cp nginx/easytive-ae.conf  /etc/nginx/sites-available/easytive-ae
ln -sf /etc/nginx/sites-available/easytive-ae /etc/nginx/sites-enabled/easytive-ae
nginx -t && systemctl reload nginx
```

4. Google Search Console: add easytive.ae as its own property and submit `https://www.easytive.com/sitemap.xml`, which lists both languages.

To hide the Arabic site again, put back a redirect to `https://www.easytive.com` in `easytive-ae`, and release a version without the language button.

## Day to day

```bash
sudo -iu easytive /srv/easytive/repo/deploy/deploy.sh   # release the latest main
journalctl -u easytive -f                               # app log
tail -f /var/log/nginx/easytive.error.log
systemctl list-timers easytive-db-ping.timer
```

- **Migrations**: `deploy.sh` doesn't run them. If a release needs one, run `npm run db:migrate` in `/srv/easytive/repo` as `easytive`.
- **Settings**: after editing `.env`, run `deploy.sh` again. Several values are read at build time.
- **Go back a release** (the last 3 are kept): `ln -sfn /srv/easytive/releases/<name> /srv/easytive/current && systemctl restart easytive`
- **nginx or systemd files changed in the repo**: `deploy.sh` doesn't install them. Copy them again as above, then `nginx -t && systemctl reload nginx`, or `systemctl daemon-reload && systemctl restart easytive`.
