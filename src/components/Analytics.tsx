"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { GoogleAnalytics } from "@next/third-parties/google";
import Clarity from "@microsoft/clarity";
import { stripLang } from "@/i18n/config";

// Visitor analytics on the public site, each off until its ID is set. IDs are
// read at build time, so redeploy after changing one. Loaded only on the site's
// own addresses (the hosts of SITE_URL and SITE_URL_AE), so local builds and visits
// by IP address aren't counted as visitors. Never on a customer's account, bag,
// checkout and orders, nor in the admin (which has its own root layout without this),
// so no third-party script runs next to a sign-in, an address or an admin session.
// Their origins are allowed in next.config.ts's CSP.
//  - Google Analytics 4: NEXT_PUBLIC_GA_ID, the "G-…" Measurement ID. GA's
//    enhanced measurement counts client-side navigations as page views.
//  - Microsoft Clarity (session recordings, heatmaps): NEXT_PUBLIC_CLARITY_ID,
//    the project ID from clarity.microsoft.com/projects/view/<id>.
const GA_ID = valid(process.env.NEXT_PUBLIC_GA_ID, /^G-[A-Z0-9]+$/);
const CLARITY_ID = valid(process.env.NEXT_PUBLIC_CLARITY_ID, /^[a-z0-9]+$/);

function valid(value: string | undefined, format: RegExp): string | null {
  const v = value?.trim();
  return v && format.test(v) ? v : null;
}

/** Starts Clarity once; init() adds www.clarity.ms/tag/<id> and skips it if already there. */
function MicrosoftClarity({ projectId }: { projectId: string }) {
  useEffect(() => Clarity.init(projectId), [projectId]);
  return null;
}

const PRIVATE = /^\/(account|bag|checkout|order|track)(\/|$)/;

/** Whether this document has loaded them. Once loaded they can't be stopped. */
let started = false;
function MarkStarted() {
  useEffect(() => {
    started = true;
  }, []);
  return null;
}

/** Moving to a private page inside the site keeps the scripts running, so load the page afresh without them. */
function LeaveBehind() {
  useEffect(() => {
    if (started) window.location.reload();
  }, []);
  return null;
}

const noSubscribe = () => () => {};

/** `siteUrls`: the site's addresses. Never on http (local dev): only the real https ones count. */
export function Analytics({ siteUrls }: { siteUrls: (string | null)[] }) {
  const hosts = siteUrls.filter((url) => url !== null).map((url) => new URL(url)).filter((url) => url.protocol === "https:").map((url) => url.host);
  const pathname = usePathname();
  // False while prerendering; checked in the browser once the page is live.
  const onSite = useSyncExternalStore(noSubscribe, () => hosts.includes(window.location.host), () => false);
  if (!onSite) return null;
  if (PRIVATE.test(stripLang(pathname ?? "/"))) return <LeaveBehind />;
  return (
    <>
      <MarkStarted />
      {GA_ID && <GoogleAnalytics gaId={GA_ID} />}
      {CLARITY_ID && <MicrosoftClarity projectId={CLARITY_ID} />}
    </>
  );
}
