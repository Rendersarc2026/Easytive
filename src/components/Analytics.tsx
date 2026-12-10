"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { GoogleAnalytics } from "@next/third-parties/google";

// Google Analytics 4 on the public site. Off until NEXT_PUBLIC_GA_ID (the
// "G-…" Measurement ID) is set; it's read at build time, so redeploy after
// changing it. Never loaded on /admin, so no third-party script runs next to
// an admin session. GA's enhanced measurement counts client-side navigations
// as page views on its own. Its origins are allowed in next.config.ts's CSP.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim();

function PublicAnalytics({ gaId }: { gaId: string }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return <GoogleAnalytics gaId={gaId} />;
}

// usePathname() needs a Suspense boundary under Cache Components (see WhatsAppButton).
export function Analytics() {
  if (!GA_ID || !/^G-[A-Z0-9]+$/.test(GA_ID)) return null;
  return (
    <Suspense fallback={null}>
      <PublicAnalytics gaId={GA_ID} />
    </Suspense>
  );
}
