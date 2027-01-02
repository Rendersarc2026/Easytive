import type { Metadata } from "next";
import { TermsAr } from "@/components/legal/terms.ar";
import { TermsEn } from "@/components/legal/terms.en";
import { LegalPage } from "@/components/LegalPage";
import { legalComplete } from "@/data/site";
import { currentDict } from "@/i18n/server";
import { alternates, langUrl, siteOpenGraph } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await currentDict();
  return {
    title: t.legal.termsTitle,
    alternates: alternates(lang, "/terms"),
    // Kept out of search results while it still has placeholders (data/site.ts).
    robots: legalComplete ? undefined : { index: false, follow: true },
    openGraph: { ...siteOpenGraph(lang), url: langUrl(lang, "/terms") },
    description: t.legal.termsDescription,
  };
}

export default async function TermsPage() {
  const { lang, t } = await currentDict();
  return <LegalPage title={t.legal.termsTitle}>{lang === "ar" ? <TermsAr /> : <TermsEn />}</LegalPage>;
}
