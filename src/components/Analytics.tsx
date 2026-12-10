"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { GoogleAnalytics } from "@next/third-parties/google";
import Clarity from "@microsoft/clarity";

// Visitor analytics on the public site, each off until its ID is set. IDs are
// read at build time, so redeploy after changing one. Never loaded on /admin,
// so no third-party script runs next to an admin session. Their origins are
// allowed in next.config.ts's CSP.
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

function PublicAnalytics() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <>
      {GA_ID && <GoogleAnalytics gaId={GA_ID} />}
      {CLARITY_ID && <MicrosoftClarity projectId={CLARITY_ID} />}
    </>
  );
}

// usePathname() needs a Suspense boundary under Cache Components (see WhatsAppButton).
export function Analytics() {
  if (!GA_ID && !CLARITY_ID) return null;
  return (
    <Suspense fallback={null}>
      <PublicAnalytics />
    </Suspense>
  );
}
