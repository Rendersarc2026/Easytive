import Link from "next/link";
import { pageNumbers, PAGE_SIZE, type Page } from "../../../../server/src/shared/pages";

/** The page asked for in an address, which anyone can edit. */
export const askedPage = (value: unknown): string => (typeof value === "string" && /^[1-9]\d{0,4}$/.test(value) ? value : "1");

type Props = Page & {
  /** What the rows are, in the plural. */
  of: string;
  link: (page: number) => string;
  /** For a table with more of the page around it: stay there instead of going to the top. */
  stay?: boolean;
};

/** Which rows are showing, and links to the others. The API sends one page of rows at a time. */
export function Pager({ of, page, pages, total, link, stay }: Props) {
  if (total === 0) return null;
  const to = (n: number, label: string, name?: string) => (
    <Link className="a-btn small ghost" href={link(n)} prefetch={false} scroll={!stay} aria-label={name} aria-current={n === page ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <div className="pa-pager">
      <p>
        {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, total)} of {total}
      </p>
      {pages > 1 && (
        <nav aria-label={`Pages of ${of}`}>
          {page > 1 && to(page - 1, "Previous")}
          {pageNumbers({ page, pages }).map((n, i) => (n ? <span key={n}>{to(n, String(n), `Page ${n}`)}</span> : <span key={`gap ${i}`}>…</span>))}
          {page < pages && to(page + 1, "Next")}
        </nav>
      )}
    </div>
  );
}
