import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Montserrat, Playfair_Display } from "next/font/google";
import "../globals.css";
import "../site.css";

// The admin has its own root layout: English only, whatever language the public
// site is shown in, and without the public site's WhatsApp button and analytics.
const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

// Admin-only typeface (a free stand-in for Gotham). Loaded here so the public
// site doesn't download it; admin.css reads it through --font-admin.
const montserrat = Montserrat({
  variable: "--font-admin",
  subsets: ["latin"],
});

// Every admin page: "<title> · Easytive admin", kept out of search results.
export const metadata: Metadata = {
  title: { default: "Easytive admin", template: "%s · Easytive admin" },
  robots: { index: false, follow: false },
  formatDetection: { telephone: false, email: false, address: false },
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${playfair.variable} antialiased`}>
      <body className="min-h-screen">
        <div className={`${montserrat.variable} a-font`}>{children}</div>
      </body>
    </html>
  );
}
