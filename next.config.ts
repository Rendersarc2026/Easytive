import type { NextConfig } from "next";
import { SCREEN_WIDTHS, THUMB_WIDTHS } from "./src/lib/media-path";

const isDev = process.env.NODE_ENV === "development";

// Sent with every response.
const securityHeaders = [
  // Browsers must not guess content types (stops a text upload running as script).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // No other site may put these pages in a frame (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // HTTPS only for two years once a browser has seen the site over HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// Content Security Policy for every page (public site and admin): everything
// must come from this site. Inline scripts stay allowed because the
// prerendered page shell that Next.js emits depends on them (a per-request
// nonce can't be put into a shell built ahead of time); the rest of the policy
// still blocks plugin content, foreign frames, <base> hijacking, forms posting
// elsewhere, and any request to another origin, which is where injected markup
// would send stolen data. If a third-party script or embed is added later
// (chat widget), its origin must be added here. Allowed today, for
// components/Analytics.tsx: Google Analytics (gtag.js from googletagmanager.com,
// hits to *.google-analytics.com, per Google's CSP guide) and Microsoft Clarity
// (script and uploads on *.clarity.ms, plus c.bing.com, per Clarity's CSP guide).
const GA_SCRIPT = "https://www.googletagmanager.com";
const GA_HITS = "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com";
const CLARITY = "https://*.clarity.ms https://c.bing.com";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${GA_SCRIPT} ${CLARITY}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${GA_HITS} ${CLARITY}`,
  "font-src 'self'",
  `connect-src 'self' ${GA_HITS} ${CLARITY}${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  // Self-contained server in .next/standalone, which deploy/deploy.sh installs as a release.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Hide the floating "N" dev-tools badge (the black circle in the corner during dev).
  devIndicators: false,
  // Don't advertise the framework in a response header.
  poweredByHeader: false,
  // Photos are resized by the /media route and cached by nginx (see src/lib/image-loader.ts).
  images: { loader: "custom", loaderFile: "./src/lib/image-loader.ts", deviceSizes: SCREEN_WIDTHS, imageSizes: THUMB_WIDTHS },
  experimental: {
    agentUpgrade: "security",
    // Admin forms can carry one image upload (capped at 4 MB in src/lib/media.ts).
    serverActions: { bodySizeLimit: "5mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The blog was renamed to the journal; keep old links and search results working.
  async redirects() {
    return [
      { source: "/blog", destination: "/journal", permanent: true },
      { source: "/blog/:path+", destination: "/journal/:path+", permanent: true },
    ];
  },
  // English pages have no prefix but live in the same folder as the Arabic ones
  // (src/app/(site)/[lang]): /about shows /en/about. Which language a visitor gets is
  // decided before this, in src/proxy.ts. These rewrites are not done there because Next.js
  // treats a proxy rewrite as another website when the server listens on 127.0.0.1
  // (deploy/systemd/easytive.service), and the page fails.
  async rewrites() {
    return {
      beforeFiles: [],
      // After files, so /robots.txt and the pictures in public/ are found first.
      afterFiles: [
        { source: "/", destination: "/en" },
        { source: "/:path((?!(?:en|ar|admin|api|media|_next)(?:/|$)).*)", destination: "/en/:path" },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: [...securityHeaders, { key: "Content-Security-Policy", value: csp }] },
    ];
  },
};

export default nextConfig;
