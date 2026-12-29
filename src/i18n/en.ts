// English text of the public site. The home intro and About copy live in
// data/site.ts (About can be overridden from the database, see data/store.ts).
// ar.ts holds the same keys in Arabic; TypeScript reports a missing one.
import { aboutCopy, homeIntro } from "../data/site";

export const en = {
  /** The brand name in running text. */
  brand: "Easytive",
  meta: {
    description: "Easytive is a science-led health brand committed to expanding the possibilities of everyday life.",
    /** Full brand description, for the Organization structured data and llms.txt. */
    brand:
      "Easytive is a science-led health brand committed to expanding the possibilities of everyday life. We bring together global health research and the expertise of doctors and scientists to develop thoughtful care, starting with urinary wellness.",
  },
  header: {
    home: "Home",
    about: "About us",
    journal: "Journals",
    primary: "Primary",
    menu: "Menu",
    logo: "Easytive home",
  },
  home: {
    title: "Easytive: science-led health, starting with urinary wellness",
    description:
      "Easytive is a science-led health brand. Doctor-written guides on urinary wellness today, with more areas of everyday health to come.",
    shareTitle: "Easytive: science-led health care for a bigger life",
    shareDescription:
      "A science-led health brand committed to expanding the possibilities of everyday life, starting with urinary wellness.",
    intro: homeIntro,
  },
  about: {
    title: "About Easytive · Science-led urinary health",
    description:
      "Easytive is a science-led health brand bringing together global health research and the expertise of doctors and scientists.",
    crumb: "About us",
    storyLabel: "Our story",
    copy: aboutCopy,
  },
  contact: {
    title: "Contact Easytive",
    description: "Contact Easytive on WhatsApp, by phone or by email.",
    label: "Contact",
    heading: "Contact us",
    whatsapp: "WhatsApp",
    phone: "Phone",
    email: "Email",
    note: "Easytive does not provide medical advice. Please speak to your doctor about any medical concern.",
  },
  journal: {
    name: "The Easy Journal",
    /** The name as a heading; *word* is shown in italics. */
    heading: "The Easy *Journal*",
    title: "The Easy Journal: bladder and urinary health",
    description: "Everyday urinary health insights from the Easytive Advisory Board, exploring habits, ingredients and movement.",
    intro: "Urinary wellness is where we begin. Explore doctor-led insights and informed perspectives on the Easytive blog.",
    empty: "The first articles are on their way.",
    all: "All articles",
    next: "Read next",
    more: "Show more articles",
    loading: "Loading articles…",
    failed: "Couldn’t load more articles.",
    retry: "Try again",
    /** Shown when an article has no Arabic version yet. */
    untranslatedTitle: "This article isn’t in Arabic yet",
    untranslatedText: "You can read it in English, or see the articles we have in Arabic.",
    readEnglish: "Read in English",
  },
  legal: {
    label: "Legal",
    updated: "Last updated",
    contact: "Contact",
    email: "Email",
    privacyTitle: "Privacy policy",
    privacyDescription: "How Easytive collects, uses and protects personal data on easytive.com, who we share it with, and your rights under Indian law.",
    termsTitle: "Terms and conditions",
    termsDescription: "The terms that apply when you use easytive.com, including our medical disclaimer, product information and intellectual property.",
  },
  footer: {
    social: "Easytive on social media",
    socialOn: "Easytive on",
    disclaimer:
      "The information provided by Easytive on this website, including our blog, is intended for general awareness and educational purposes only. It is not intended to diagnose, treat, cure or prevent any disease, or serve as a substitute for professional medical advice. Always consult a qualified healthcare professional regarding any medical condition or before starting any supplement. In case of an emergency, seek immediate medical attention.",
    contact: "Contact us",
    privacy: "Privacy policy",
    terms: "Terms and conditions",
  },
  newsletter: {
    title: "The Easy Letter",
    text: "One short email a fortnight on bladder health, hydration and habits.",
    email: "Email address",
    submit: "Subscribe",
    preview: "Thank you. This is a website preview, so sign-ups are not collected yet.",
  },
  whatsapp: {
    label: "Chat with Easytive on WhatsApp",
    message: "Hi Easytive, I have a question.",
  },
  /** The question asked a few seconds after the site opens (components/CountryPrompt.tsx). */
  country: {
    title: "Where are you from?",
    close: "Close",
    names: {
      in: "India",
      ae: "UAE",
      sa: "Saudi Arabia",
      qa: "Qatar",
      kw: "Kuwait",
      bh: "Bahrain",
      om: "Oman",
      za: "South Africa",
      mu: "Mauritius",
      re: "Réunion",
      us: "USA",
      eu: "Europe",
      other: "Other",
    },
  },
  notFound: {
    title: "Page not found",
    text: "This page doesn’t exist.",
    back: "Back to home",
  },
  loading: "Loading…",
};

export type Dict = typeof en;
