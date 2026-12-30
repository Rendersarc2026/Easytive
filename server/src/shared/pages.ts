/** Rows on one page of an admin table, as chosen under it. */
export const PAGE_SIZES = [10, 20, 30, 40, 50] as const;
export const PAGE_SIZE = 20;
/** Products on one page of the shop: whole rows at two, three and four across. */
export const SHOP_PAGE_SIZE = 12;

/** `size` is the most rows a page holds. */
export type Page = { page: number; size: number; pages: number; total: number };
/** What a list is asked for. */
export type Asked = Pick<Page, "page" | "size">;

/** The page to show. One past the end, as after a search or from an old link, becomes the last. */
export function pageOf(total: number, { page, size }: Asked): Page {
  const pages = Math.max(1, Math.ceil(total / size));
  return { page: Math.min(Math.max(1, page), pages), size, pages, total };
}

/** How many rows come before it. */
export const skipped = ({ page, size }: Asked) => (page - 1) * size;

/** The numbers to offer: first, last and those around this one. 0 is a gap. */
export function pageNumbers({ page, pages }: Pick<Page, "page" | "pages">): number[] {
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return near.flatMap((n, i) => {
    const gap = i ? n - near[i - 1]! : 1;
    // A gap of one number shows that number.
    return gap === 1 ? [n] : gap === 2 ? [n - 1, n] : [0, n];
  });
}
