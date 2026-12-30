"use client";

import { Suspense, useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { GoogleAnalytics } from "@next/third-parties/google";
import Clarity from "@microsoft/clarity";

// Visitor analytics on the public site, each off until its ID is set. IDs are
// read at build time, so redeploy after changing one. Loaded only on the site's
// own address (SITE_URL's host), so Vercel's deployment URLs, preview links and
// the robot that screenshots each deploy aren't counted as visitors, and never
// on /admin or a customer's account, bag, checkout and orders, so no
// third-party script runs next to a sign-in, an address or an admin session.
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

const PRIVATE = /^\/(admin|account|bag|checkout|order)(\/|$)/;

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

function PublicAnalytics({ host }: { host: string }) {
  const pathname = usePathname();
  // False while prerendering; checked in the browser once the page is live.
  const onSite = useSyncExternalStore(noSubscribe, () => window.location.host === host, () => false);
  if (!onSite) return null;
  if (PRIVATE.test(pathname ?? "")) return <LeaveBehind />;
  return (
    <>
      <MarkStarted />
      {GA_ID && <GoogleAnalytics gaId={GA_ID} />}
      {CLARITY_ID && <MicrosoftClarity projectId={CLARITY_ID} />}
    </>
  );
}

// usePathname() needs a Suspense boundary under Cache Components (see WhatsAppButton).
export function Analytics({ siteUrl }: { siteUrl: string }) {
  const site = new URL(siteUrl);
  // Never on http (local dev): only the real https address counts.
  if ((!GA_ID && !CLARITY_ID) || site.protocol !== "https:") return null;
  return (
    <Suspense fallback={null}>
      <PublicAnalytics host={site.host} />
    </Suspense>
  );
}
