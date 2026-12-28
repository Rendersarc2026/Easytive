// Calls the site's /api/cron/db-ping on this server. Run daily by
// deploy/systemd/easytive-db-ping.timer; exits non-zero on failure so it shows up in
// `systemctl --failed`.

const res = await fetch("http://127.0.0.1:3100/api/cron/db-ping", {
  headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
  signal: AbortSignal.timeout(60_000),
});
console.log(res.status, await res.text());
if (!res.ok) process.exitCode = 1;
