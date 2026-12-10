import type { Metadata } from "next";
import { Playfair_Display } from "next/font/google";
import "./globals.css";
import "./site.css";
import { SHARE_IMAGE, SITE_LANGUAGE, SITE_META_DESCRIPTION, SITE_NAME, SITE_URL, siteOpenGraph } from "@/lib/site";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { Analytics } from "@/components/Analytics";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

// Defaults for every page. Pages set their own `title` (shown as "<title> · Easytive")
// and `alternates.canonical`.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_META_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: siteOpenGraph,
  twitter: { card: "summary_large_image", site: "@easytivehealth", images: [SHARE_IMAGE] },
  formatDetection: { telephone: false, email: false, address: false },
  // Search Console / Bing Webmaster Tools ownership tags, from their "HTML tag" option.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={SITE_LANGUAGE} data-scroll-behavior="smooth" className={`${playfair.variable} antialiased`}>
      <body className="min-h-screen">
        {children}
        <WhatsAppButton />
      </body>
      <Analytics siteUrl={SITE_URL} />
    </html>
  );
}
