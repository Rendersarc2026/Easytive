/** Rows on one page of any admin table. */
export const PAGE_SIZE = 20;
/** Products on one page of the shop: whole rows at two, three and four across. */
export const SHOP_PAGE_SIZE = 12;

export type Page = { page: number; pages: number; total: number };

/** The page to show. One past the end, as after a search or from an old link, becomes the last. */
export function pageOf(total: number, asked: number, size = PAGE_SIZE): Page {
  const pages = Math.max(1, Math.ceil(total / size));
  return { page: Math.min(Math.max(1, asked), pages), pages, total };
}

/** How many rows come before it. */
export const skipped = ({ page }: Page, size = PAGE_SIZE) => (page - 1) * size;

/** The numbers to offer: first, last and those around this one. 0 is a gap. */
export function pageNumbers({ page, pages }: Pick<Page, "page" | "pages">): number[] {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return near.flatMap((n, i) => {
    const gap = i ? n - near[i - 1]! : 1;
    // A gap of one number shows that number.
    return gap === 1 ? [n] : gap === 2 ? [n - 1, n] : [0, n];
  });
}
