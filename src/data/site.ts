// Default content for the pre-launch site (Home and About). The full-site
// content (products, reviews, FAQ, creators…) lives on the abin/future-update branch.
// PLACEHOLDER: the doctors are sample copy. Replace with verified Easytive
// content before launch.

import { SHOP_ENABLED } from "../lib/shop.ts";

// Pre-launch header (plus Shop, once the store is on): Home, About us and the journal, nothing else.
export const prelaunchNav: { label: string; href: string }[] = [
  { label: "Home", href: "/" },
  ...(SHOP_ENABLED ? [{ label: "Shop", href: "/shop" }] : []),
  { label: "About us", href: "/about" },
  { label: "Journals", href: "/journal" },
];

// ---- WhatsApp (floating chat button, components/WhatsAppButton.tsx) ----------
// Easytive Support business number, digits only with country code (+91 90481 18666).
export const whatsapp = {
  number: "919048118666",
  /** The same number as people write it (Contact page). */
  display: "+91 90481 18666",
  message: "Hi Easytive, I have a question.",
};

// ---- Hero video (pre-launch home) --------------------------------------------
// Two cuts in the storage bucket, uploaded with scripts/upload-media.mjs:
// 1280×720 for wide screens, 1080×1344 for phones and portrait screens (the wide
// cut would crop its headline there). Muted, ~8s, looped.
// `poster` is each video's first frame, shown until it starts playing.

export const heroVideo = {
  desktop: {
    src: "/media/uploads/2026/09335fcd-bd75-41a4-8d99-de9b6664d554.mp4",
    poster: "/media/uploads/2026/b9f2d2da-1939-4799-813a-59dec2678cc6.jpg",
  },
  mobile: {
    src: "/media/uploads/2026/d77f793c-5fdc-44e6-bba8-61d6044370cc.mp4",
    poster: "/media/uploads/2026/db24a1ee-e5ba-4118-ae45-7b5bed2b698a.jpg",
  },
};

/** Screens that get the 4:5 cut. Phones (≤760px) also get a 4:5 hero frame in site.css. */
export const HERO_MOBILE_QUERY = "(max-width: 760px), (orientation: portrait)";
/** Every screen HERO_MOBILE_QUERY doesn't match. */
export const HERO_DESKTOP_QUERY = "(min-width: 760.02px) and (orientation: landscape)";

// ---- Home intro (under the hero) -------------------------------------------------
// The page's visible h1 and the line under it, from the developer brief, word for word.
// The "What is Easytive?" body is the About intro until the content writer's text arrives.
export const homeIntro = {
  heading: "Easytive: science-led health care for a bigger life",
  line: "Guided by doctors and scientists, we turn global health research into everyday care, starting with urinary wellness.",
  whatHeading: "What is Easytive?",
};

// ---- Medical advisory board ------------------------------------------------
// PLACEHOLDER: names, roles and photos. Silhouettes until real headshots arrive.

export const doctors = [
  {
    name: "Dr. Ananya Rao",
    role: "Urology",
    reviews: "every formula and dose, and the claims on every pack.",
  },
  {
    name: "Dr. Kabir Mehta",
    role: "Internal medicine",
    reviews:
      "interactions with common medicines and who should check with a doctor first.",
  },
  {
    name: "Dr. Meera Nair",
    role: "Women's health",
    reviews: "Pro-Flora, Comfort and all advice for pregnancy and menopause.",
  },
  {
    name: "Dr. Arjun Iyer",
    role: "Formulation",
    reviews: "ingredient sourcing, botanicals and every batch report.",
  },
];

// ---- About page ---------------------------------------------------------------
// Copy from the "About Easytive" brief. In headings, *word* is shown in italics.

type AboutPrinciple = { label: string; title: string; body: string };

export type AboutCopy = {
  eyebrow: string;
  heading: string;
  intro: string;
  statement: string;
  story: string[];
  valuesHeading: string;
  principles: AboutPrinciple[];
  teamHeading: string;
  teamSub: string;
};

/** When the About copy above last changed (YYYY-MM-DD), for the sitemap. Bump it with the copy. */
export const ABOUT_COPY_UPDATED = "2026-11-30";

export const aboutCopy: AboutCopy = {
  eyebrow: "About Easytive",
  heading: "Make room for *more* of life.",
  intro:
    "Easytive is a science-led health brand committed to expanding the possibilities of everyday life. We bring together global health research and the expertise of doctors and scientists to develop thoughtful care that helps people live beyond the limitations of their health.",
  statement: "No one should have to live a smaller life because of their body.",
  story: [
    "Health shapes how we experience the world. Yet, many health concerns quietly influence the choices we make, the experiences we avoid and the possibilities we hold back from.",
    "We believe this should not be the way.",
    "Easytive was founded on a simple conviction: better science should lead to better ways of living. We follow advances in health research, work alongside doctors and scientists, and translate scientific understanding into thoughtful every day care that makes a meaningful difference in people's lives.",
    "We began with urinary health, an essential part of wellbeing that deserves greater understanding, better conversations and more considered care.",
    "Our ambition goes beyond any one area of health. As science advances, so will our work, continually exploring new ways to help people experience life with greater freedom and fewer limitations.",
  ],
  valuesHeading: "What guides *us*",
  principles: [
    {
      label: "Research",
      title: "Grounded in science. Informed by the world.",
      body: "We look beyond boundaries to follow the latest clinical research and scientific discoveries. We examine the evidence, understand its relevance and consider the needs of the people and communities we serve.",
    },
    {
      label: "Formulation",
      title: "Thoughtfully developed for real human needs.",
      body: "Human health is complex and individual. We consider the science behind age, genetics, lifestyle and other influencing factors to develop formulations with purpose, precision and individual differences in mind.",
    },
    {
      label: "Advice",
      title: "Expertise behind every decision.",
      body: "Medical knowledge is fundamental to what we do. Doctors and scientists guide our approach, bringing clinical understanding and scientific scrutiny to our formulations and the health information we share.",
    },
  ],
  teamHeading: "Meet the minds behind the *science*.",
  teamSub:
    "Doctors and scientists guide our approach to health, shape our formulations and bring scientific knowledge into everyday care.",
};

// ---- Social profiles (footer icons, components/sections/Footer.tsx; Organization `sameAs` on the home page) ----
export const socials = [
  { name: "Instagram", href: "https://www.instagram.com/easytiveofficial/" },
  {
    name: "Facebook",
    href: "https://www.facebook.com/people/EasytiveOfficial/61596274130972/",
  },
  { name: "X", href: "https://x.com/easytivehealth" },
  { name: "LinkedIn", href: "https://www.linkedin.com/company/easytive" },
] as const;

export type SocialName = (typeof socials)[number]["name"];

// ---- Directory listings (Organization `sameAs`, not shown in the footer) -------
// Add each business listing once it is live and verified: Google Business Profile
// (its share link), Bing Places, Justdial, Crunchbase, Trustpilot, etc.
// Use the listing's public URL, not its edit/dashboard URL.
export const listings: string[] = [];

// ---- Business address (legal pages, Organization structured data) -------------
// The one source for the address. Directory listings must copy it character for
// character, so search engines match them to the site.
// PLACEHOLDER: fill in the bracketed values.
export const businessAddress = {
  streetAddress: "[Registered office address]",
  addressLocality: "Kochi",
  addressRegion: "Kerala",
  postalCode: "[PIN code]",
  addressCountry: "IN",
};

// ---- Legal pages (/privacy, /terms) --------------------------------------------
// PLACEHOLDER: fill in the bracketed values. Until none are left, both pages are
// noindex and stay out of the sitemap (legalComplete).
export const legal = {
  company: "[Registered company name]",
  address: `${businessAddress.streetAddress}, ${businessAddress.addressLocality}, ${businessAddress.addressRegion} ${businessAddress.postalCode}, India`,
  email: "info@easytive.com",
  grievanceOfficer: "[Grievance Officer name]",
  jurisdiction: "Kochi, Kerala",
  updated: "30 November 2026",
};

/** True once no bracketed placeholder is left above. */
export const legalComplete = !Object.values(legal).some((v) => v.includes("["));
