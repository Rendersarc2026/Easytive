#!/usr/bin/env bash
# Build and release the site on the droplet. Run as the easytive user:
#
#   sudo -iu easytive /srv/easytive/repo/deploy/deploy.sh
#
# Builds /srv/easytive/repo into a new folder under releases/, then switches
# "current" to it and restarts the app. A failed build leaves the running site alone;
# a release that doesn't answer is switched back to the previous one.
# Database migrations are not run here: see deploy/README.md.
set -euo pipefail
umask 077

main() {
  local base=/srv/easytive repo=/srv/easytive/repo keep=3
  local release previous

  cd "$repo"
  if ! grep -qE '^SITE_URL="?https://' .env; then
    echo "error: set SITE_URL=https://www.easytive.com in $repo/.env" >&2
    exit 1
  fi

  echo "==> Updating the code"
  git pull --ff-only

  echo "==> Building"
  npm ci
  npm run build

  release="$base/releases/$(date -u +%Y%m%d%H%M%S)-$(git rev-parse --short HEAD)"
  mkdir -p "$base/releases"
  cp -a .next/standalone "$release" # includes a copy of .env
  cp -a .next/static "$release/.next/static"
  cp -a public "$release/public"

  previous=$(readlink "$base/current" || true)
  switch_to "$base" "$release"

  if ! healthy; then
    echo "error: the new release does not answer. See: journalctl -u easytive -n 50" >&2
    if [[ -n "$previous" ]]; then
      echo "==> Going back to $previous" >&2
      switch_to "$base" "$previous"
    fi
    exit 1
  fi

  # Folder names start with the date, so the oldest sort first.
  ls -1d "$base"/releases/*/ | head -n "-$keep" | xargs -r rm -rf --
  echo "==> Live: $release"
}

switch_to() {
  ln -sfn "$2" "$1/current.new"
  mv -T "$1/current.new" "$1/current"
  sudo /usr/bin/systemctl restart easytive
}

healthy() {
  for _ in $(seq 1 30); do
    curl -fs -o /dev/null --max-time 5 http://127.0.0.1:3100/ && return 0
    sleep 1
  done
  return 1
}

# In a function, so git pull replacing this file mid-run is harmless.
main "$@"
exit
