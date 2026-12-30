import Link from "next/link";
import { pageNumbers, PAGE_SIZES, type Page } from "../../../../server/src/shared/pages";
import { RowsSelect } from "./rows-select";

/** The page asked for in an address, which anyone can edit. */
export const askedPage = (value: unknown): string => (typeof value === "string" && /^[1-9]\d{0,4}$/.test(value) ? value : "1");

type Props = Page & {
  /** What the rows are, in the plural. */
  of: string;
  link: (page: number) => string;
  /** For a table with more of the page around it: stay there instead of going to the top. */
  stay?: boolean;
};

/** Which rows are showing, how many at a time, and links to the others. The API sends one page of rows at a time. */
export function Pager({ of, page, size, pages, total, link, stay }: Props) {
  if (total === 0) return null;
  const first = (page - 1) * size + 1;
  const to = (n: number, label: string, name?: string) => (
    <Link className="a-btn small ghost" href={link(n)} prefetch={false} scroll={!stay} aria-label={name} aria-current={n === page ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <div className="pa-pager">
      <div className="pa-rows">
        <p>
          {first} to {Math.min(page * size, total)} of {total}
        </p>
        {/* With another size, the page that holds the row now at the top. */}
        {total > PAGE_SIZES[0] && <RowsSelect of={of} size={size} options={PAGE_SIZES.map((n) => ({ size: n, href: link(Math.ceil(first / n)) }))} stay={stay} />}
      </div>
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
