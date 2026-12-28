import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { HomeLink } from "@/components/HomeLink";
import { Footer } from "@/components/sections/Footer";
import { legal, whatsapp } from "@/data/site";
import { currentDict } from "@/i18n/server";

// Shared layout for /privacy and /terms: title, last-updated date, then the sections.
export async function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const { lang, t } = await currentDict();
  return (
    <>
      <Header />
      <main className="legal">
        <div className="wrap">
          <span className="label">{t.legal.label}</span>
          <h1>{title}</h1>
          <p className="legal-date">{t.legal.updated} {lang === "ar" ? legal.updatedAr : legal.updated}</p>
          <div className="legal-body">{children}</div>
        </div>
      </main>
      <Footer />
    </>
  );
}

/** Contact block both pages end with. */
export async function LegalContact() {
  const { t } = await currentDict();
  return (
    <p>
      <HomeLink />
      <br />
      {t.legal.contact}:{" "}
      <a href={`tel:+${whatsapp.number}`}>
        <bdi dir="ltr">{whatsapp.display}</bdi>
      </a>
      <br />
      {t.legal.email}: <a href={`mailto:${legal.email}`}>{legal.email}</a>
    </p>
  );
}
