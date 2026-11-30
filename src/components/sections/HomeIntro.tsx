import Link from "next/link";
import { PostCard } from "@/app/journal/post-card";
import { linkBrand } from "@/components/HomeLink";
import { Arrow } from "@/components/icons";
import { getPublicPage } from "@/data/blog";
import { homeHeading } from "@/data/site";
import { getSiteData } from "@/data/store";

// Under the home hero: what Easytive is (the page's h1 and the About intro)
// and the three latest articles. Gives search engines text and links that the
// hero video can't.
export async function HomeIntro() {
  const [{ about }, { posts }] = await Promise.all([getSiteData(), getPublicPage(null)]);
  return (
    <>
      <section className="about-intro home-intro">
        <div className="wrap">
          <span className="label">{linkBrand(about.eyebrow)}</span>
          <h1>{homeHeading}</h1>
          <p>{linkBrand(about.intro)}</p>
          <a className="link" href="/about">
            About Us <Arrow />
          </a>
        </div>
      </section>
      {posts.length > 0 && (
        <section className="journal home-journal" aria-labelledby="home-journal-title">
          <div className="wrap">
            <div className="shead">
              <h2 id="home-journal-title">
                The Easy <em>Journal</em>
              </h2>
              <Link className="link" href="/journal">
                All articles <Arrow />
              </Link>
            </div>
            <div className="posts">
              {posts.slice(0, 3).map((p) => (
                <PostCard key={p.slug} post={p} heading="h3" />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
