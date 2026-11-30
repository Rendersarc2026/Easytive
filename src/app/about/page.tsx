import type { Metadata } from "next";
import { Emphasis } from "@/components/Emphasis";
import { linkBrand } from "@/components/HomeLink";
import { Header } from "@/components/Header";
import { Board } from "@/components/sections/Board";
import { Footer } from "@/components/sections/Footer";
import { getSiteData } from "@/data/store";
import { siteOpenGraph } from "@/lib/site";

// About page. All copy is editable in the admin (About us); the defaults in
// data/site.ts follow the "About Easytive" brief word for word.
export const metadata: Metadata = {
  title: { absolute: "About Easytive · Science-led urinary health" },
  alternates: { canonical: "/about" },
  openGraph: { ...siteOpenGraph, url: "/about" },
  description:
    "Easytive is a science-led health brand bringing together global health research and the expertise of doctors and scientists.",
};

// "Meet the minds behind the science" team section — hidden for now.
// Flip to true to show it again.
const SHOW_TEAM = false;

export default async function AboutPage() {
  const { about, doctors } = await getSiteData();
  return (
    <>
      <Header />
      <main className="about">
        <section className="about-intro">
          <div className="wrap">
            <span className="label">{linkBrand(about.eyebrow)}</span>
            <h1>
              <Emphasis text={about.heading} />
            </h1>
            <p>{linkBrand(about.intro)}</p>
          </div>
        </section>

        <section className="note" aria-label="Our story">
          <div className="wrap">
            <p className="l">{linkBrand(about.statement)}</p>
            <div className="r">
              {about.story.map((p, i) => (
                <p key={i}>{linkBrand(p)}</p>
              ))}
            </div>
          </div>
        </section>

        {about.principles.length > 0 && (
          <section className="about-values">
            <div className="wrap">
              <div className="shead">
                <h2>
                  <Emphasis text={about.valuesHeading} />
                </h2>
              </div>
              <div className="posts">
                {about.principles.map((p, i) => (
                  <article className="post" key={i}>
                    <span className="label">{linkBrand(p.label)}</span>
                    <h3>{linkBrand(p.title)}</h3>
                    <p>{linkBrand(p.body)}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {SHOW_TEAM && (
          <Board
            doctors={doctors}
            title={<Emphasis text={about.teamHeading} />}
            sub={about.teamSub}
            link={{ label: "Read the Easy Journal", href: "/journal" }}
          />
        )}
      </main>
      <Footer />
    </>
  );
}
