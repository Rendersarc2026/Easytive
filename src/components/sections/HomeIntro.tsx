import Link from "next/link";
import { PostCard } from "@/app/journal/post-card";
import { linkBrand } from "@/components/HomeLink";
import { Arrow } from "@/components/icons";
import { getPublicPage } from "@/data/blog";
import { homeIntro } from "@/data/site";
import { getSiteData } from "@/data/store";

/** How many of the latest articles the home page lists: two full rows of the 3-column grid. */
const HOME_POSTS = 6;

// Under the home hero: the page's h1 (what Easytive is, in one line), the
// About intro, and the latest articles. Gives search engines text and links
// that the hero video can't.
export async function HomeIntro() {
  const [{ about }, { posts }] = await Promise.all([getSiteData(), getPublicPage(null)]);
  return (
    <>
      <section className="about-intro home-intro">
        <div className="wrap">
          {/* Not run through linkBrand: a link home, on the home page, inside the h1, helps no one. */}
          <h1>{homeIntro.heading}</h1>
          <p>{homeIntro.line}</p>
        </div>
      </section>
      <section className="about-intro home-what" aria-labelledby="home-what-title">
        <div className="wrap">
          <h2 id="home-what-title">{homeIntro.whatHeading}</h2>
          <p>{linkBrand(about.intro)}</p>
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
              {posts.slice(0, HOME_POSTS).map((p) => (
                <PostCard key={p.slug} post={p} heading="h3" />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
