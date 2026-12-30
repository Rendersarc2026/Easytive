import Image from "next/image";
import { ConfirmButton, Spinner, SubmitButton } from "@/app/admin/buttons";
import { Tip } from "@/app/admin/tip";
import { bodyToText, type BlogPost } from "@/data/blog";
import { deleteArticle, saveArticle } from "../actions";
import { Icon } from "../icons";
import { PhotoField } from "../photo-field";

// One post in the admin list, and the form fields shared by "edit post" and
// "new post". Rendered by the page for the first 9 posts and by the
// load-more server function for the rest, so every row is identical.

const Req = () => (
  <span className="a-req" aria-hidden>
    {" "}
    *
  </span>
);

/** Rough reading time at 200 words a minute. */
function readMinutes(body: string[]): number {
  const words = body.join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Title, subtitle, tag, author (with photo), date, cover and text. `post` prefills them (editing); without it they start empty. */
export function PostFields({ post, idPrefix, autoFocus = false }: { post?: BlogPost; idPrefix: string; autoFocus?: boolean }) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      <div className="a-field">
        <label className="a-label" htmlFor={id("title")}>
          Title
          <Req />
        </label>
        <input className="a-input" id={id("title")} name="title" defaultValue={post?.title} required maxLength={200} autoFocus={autoFocus} />
        <span className="a-fielderr">Add a title.</span>
      </div>
      <div className="a-grid2">
        <div className="a-field">
          <label className="a-label" htmlFor={id("subtitle")}>
            Subtitle
          </label>
          <input className="a-input" id={id("subtitle")} name="subtitle" defaultValue={post?.subtitle} placeholder="Common Reasons Explained" maxLength={200} />
        </div>
        <div className="a-field">
          <label className="a-label" htmlFor={id("subtitleNote")}>
            Subtitle note
          </label>
          <input className="a-input" id={id("subtitleNote")} name="subtitleNote" defaultValue={post?.subtitleNote} placeholder="( Doctor-reviewed )" maxLength={120} />
        </div>
      </div>
      <div className="a-grid3">
        <div className="a-field">
          <label className="a-label" htmlFor={id("tag")}>
            Tag
          </label>
          <input className="a-input" id={id("tag")} name="tag" defaultValue={post?.tag} placeholder="Habits" maxLength={80} />
        </div>
        <div className="a-field">
          <label className="a-label" htmlFor={id("author")}>
            Author
            <Req />
          </label>
          <input className="a-input" id={id("author")} name="author" defaultValue={post?.author} placeholder="Dr. Pankaj Tripathi" required maxLength={120} />
          <span className="a-fielderr">Add the author.</span>
        </div>
        <div className="a-field">
          <label className="a-label" htmlFor={id("date")}>
            Date
            <Req />
          </label>
          <input className="a-input" id={id("date")} name="date" type="date" defaultValue={post?.publishedOn} required />
          <span className="a-fielderr">Pick a date.</span>
        </div>
      </div>
      <div className="a-grid2 even">
        <div className="a-field">
          <label className="a-label" htmlFor={id("authorQualifications")}>
            Author qualifications
          </label>
          <input
            className="a-input"
            id={id("authorQualifications")}
            name="authorQualifications"
            defaultValue={post?.authorQualifications}
            placeholder="MBBS, MD (Pathology),"
            maxLength={150}
          />
        </div>
        <div className="a-field">
          <label className="a-label" htmlFor={id("authorRegistration")}>
            Author registration
          </label>
          <input
            className="a-input"
            id={id("authorRegistration")}
            name="authorRegistration"
            defaultValue={post?.authorRegistration}
            placeholder="Reg. No. 37061, Delhi Medical Council"
            maxLength={150}
          />
        </div>
      </div>
      <PhotoField
        current={post?.authorPhoto ?? ""}
        id={id("authorPhoto")}
        label="Doctor photo (optional)"
        name="authorPhoto"
        removeName="removeAuthorPhoto"
      />
      <PhotoField current={post?.cover ?? ""} id={id("cover")} label="Cover photo" required={!post?.cover} />
      <div className="a-field">
        <label className="a-label" htmlFor={id("body")}>
          Post
          <Req />
        </label>
        <textarea className="a-input area tall" id={id("body")} name="body" rows={12} defaultValue={post ? bodyToText(post.body) : undefined} required />
        <span className="a-fielderr">Write the post.</span>
        <span className="a-cardhint">Leave a blank line between paragraphs. Wrap words in *stars* to make them bold.</span>
      </div>
      <div className="a-field">
        <label className="a-label" htmlFor={id("reviewNote")}>
          Review note
        </label>
        <textarea
          className="a-input area"
          id={id("reviewNote")}
          name="reviewNote"
          rows={2}
          defaultValue={post?.reviewNote}
          placeholder={"Medically reviewed by Dr Pankaj Tripathi, MBBS, MD (Pathology)·\nReg. No. 37061, Delhi Medical Council."}
          maxLength={500}
        />
        <span className="a-cardhint">Shown at the end of the post, under the line, in small italics. Each line stays on its own line.</span>
      </div>
    </>
  );
}

function Cover({ post }: { post: BlogPost }) {
  if (!post.cover) {
    return (
      <span className="bp-cover empty" aria-hidden>
        No cover
      </span>
    );
  }
  return <Image className="bp-cover" src={post.cover} alt="" width={160} height={100} sizes="320px" />;
}

/** A post: summary that opens into its edit form, with View and Delete beside it (sibling forms: HTML forbids nesting). */
export function PostRow({ post: d }: { post: BlogPost }) {
  return (
    <article className="bp">
      <details className="bp-main">
        <summary className="bp-sum">
          <Cover post={d} />
          <span className="bp-text">
            <span className="bp-chips">
              <span className={`bp-status${d.slug ? " live" : ""}`}>{d.slug ? "Live" : "Draft"}</span>
              {d.tag && <span className="bp-tag">{d.tag}</span>}
            </span>
            <strong className="bp-title">{d.title || "Untitled post"}</strong>
            <span className="bp-meta">
              {d.author && <span>{d.author}</span>}
              <span>{d.date || "No date"}</span>
              {d.body.length > 0 && <span>{readMinutes(d.body)} min read</span>}
            </span>
          </span>
          <span className="bp-edit" aria-hidden>
            <span className="when-closed">Edit</span>
            <span className="when-open">Close</span>
          </span>
        </summary>
        <form action={saveArticle} className="a-form bp-form">
          <input type="hidden" name="id" value={d.id} />
          <PostFields post={d} idPrefix={`p${d.id}`} />
          <div className="a-actions">
            <SubmitButton className="a-btn small" pendingLabel="Saving…">
              Save post
            </SubmitButton>
            {d.slug && (
              <a className="a-btn small ghost" href={`/journal/${d.slug}`} target="_blank" rel="noreferrer">
                View on site
              </a>
            )}
          </div>
        </form>
      </details>
      <div className="bp-side">
        {d.slug && (
          <Tip text="View on site">
            <a className="bp-icon" href={`/journal/${d.slug}`} target="_blank" rel="noreferrer" aria-label={`View on site: ${d.title}`}>
              <Icon name="shop" />
            </a>
          </Tip>
        )}
        <form action={deleteArticle}>
          <input type="hidden" name="id" value={d.id} />
          <ConfirmButton
            className="bp-icon danger"
            tip="Delete"
            name={`Delete: ${d.title || "untitled post"}`}
            title={`Delete "${d.title || "this post"}"?`}
            message="It comes off the blog and this list straight away. It's kept in the database, so it can be restored there if needed."
            confirmLabel="Delete"
            pendingLabel={<Spinner label="Deleting" />}
            danger
          >
            <Icon name="remove" />
          </ConfirmButton>
        </form>
      </div>
    </article>
  );
}
