import type { Metadata } from "next";
import { PrivacyAr } from "@/components/legal/privacy.ar";
import { PrivacyEn } from "@/components/legal/privacy.en";
import { LegalPage } from "@/components/LegalPage";
import { legalComplete } from "@/data/site";
import { currentDict } from "@/i18n/server";
import { alternates, langUrl, siteOpenGraph } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  return {
    title: t.legal.privacyTitle,
    alternates: alternates(lang, "/privacy"),
    // Kept out of search results while it still has placeholders (data/site.ts).
    robots: legalComplete ? undefined : { index: false, follow: true },
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, "/privacy") },
    description: t.legal.privacyDescription,
  };
}

export default async function PrivacyPage() {
  const { lang, t } = await currentDict();
  return <LegalPage title={t.legal.privacyTitle}>{lang === "ar" ? <PrivacyAr /> : <PrivacyEn />}</LegalPage>;
}
