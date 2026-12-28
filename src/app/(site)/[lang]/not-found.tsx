import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { localePath } from "@/i18n/config";
import { currentDict } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentDict()).t.notFound.title, robots: { index: false } };
}

// Shown for any address the site doesn't have ([...missing]), and when a page
// calls notFound() (e.g. a blog post that was deleted). Just the 404 and a way home.
export default async function NotFound() {
  const { lang, t } = await currentDict();
  return (
    <>
      <Header />
      <main className="nf" aria-labelledby="nf-title">
        <h1 id="nf-title">404</h1>
        <p>{t.notFound.text}</p>
        <Link className="btn btn-dark" href={localePath(lang, "/")}>
          {t.notFound.back}
        </Link>
      </main>
    </>
  );
}
