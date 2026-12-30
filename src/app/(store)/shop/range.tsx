"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, type ComponentProps } from "react";
import { ProductCard, SampleNote } from "@/components/shop/ProductCard";
import { categoriesOf, filterProducts, readFilters, SORTS, type Filters, type Product } from "@/lib/catalogue";

/** The list follows the search box once typing has paused for this long (a debounce). */
const TYPING_PAUSE_MS = 300;

const icon = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", "aria-hidden": true } as const;

function address({ category, q, sort }: Filters): string {
  const query = new URLSearchParams();
  if (category) query.set("category", category);
  if (q) query.set("q", q);
  if (sort !== "featured") query.set("sort", sort);
  return `/shop${query.size ? `?${query}` : ""}`;
}

/** The whole range is already here, so a filter only changes the address, without asking the server. */
function FilterLink(props: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return (
    <Link
      {...props}
      onNavigate={(e) => {
        e.preventDefault();
        window.history.pushState(null, "", props.href);
      }}
    />
  );
}

export function Range({ products }: { products: Product[] }) {
  const filters = readFilters(Object.fromEntries(useSearchParams()));
  const { q, sort } = filters;
  const search = useRef<HTMLInputElement>(null);
  const order = useRef<HTMLSelectElement>(null);
  const timer = useRef<number>(undefined);

  // A link or the Back button can change the filters too. Text being typed is left alone.
  useEffect(() => {
    if (search.current && search.current !== document.activeElement) search.current.value = q;
    if (order.current) order.current.value = sort;
  }, [q, sort]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const apply = () => {
    window.clearTimeout(timer.current);
    const { category } = readFilters(Object.fromEntries(new URLSearchParams(window.location.search)));
    // Replaced, not added, so Back doesn't step through every pause in typing.
    window.history.replaceState(null, "", address(readFilters({ category, q: search.current?.value, sort: order.current?.value })));
  };
  const applySoon = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(apply, TYPING_PAUSE_MS);
  };

  const clear = () => {
    if (!search.current) return;
    search.current.value = "";
    search.current.focus();
    apply();
  };

  const shown = filterProducts(products, filters);
  const categories = [{ slug: "", name: "All" }, ...categoriesOf(products)];
  return (
    <>
      <div className="shop-bar">
        <nav className="cats" aria-label="Categories">
          {categories.map((c) => (
            <FilterLink key={c.slug} href={address({ ...filters, category: c.slug })} aria-current={c.slug === filters.category ? "page" : undefined}>
              {c.name}
            </FilterLink>
          ))}
        </nav>
        <search>
          <form
            id="shop-find"
            action="/shop"
            className="shop-find"
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            {filters.category && <input type="hidden" name="category" value={filters.category} />}
            <svg {...icon}>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input ref={search} id="shop-q" type="search" name="q" aria-label="Search products" placeholder="Search products" defaultValue={q} onChange={applySoon} maxLength={80} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
            <button type="button" aria-label="Clear search" title="Clear search" onClick={clear}>
              <svg {...icon}>
                <path d="m7 7 10 10M17 7 7 17" />
              </svg>
            </button>
          </form>
        </search>
      </div>
      <SampleNote products={products} />
      <div className="shop-listhead">
        <p className="shop-count" role="status">
          {shown.length} {shown.length === 1 ? "product" : "products"}
          {q && ` for “${q}”`}
        </p>
        <div className="shop-sort">
          <label htmlFor="shop-sort">Sort by</label>
          <select ref={order} id="shop-sort" form="shop-find" name="sort" defaultValue={sort} onChange={apply}>
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <svg {...icon}>
            <path d="m7 10 5 5 5-5" />
          </svg>
        </div>
      </div>
      {shown.length > 0 ? (
        <div className="grid">
          {shown.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      ) : (
        <div className="shop-empty">
          <h2>Nothing matches that</h2>
          <p>Try an ingredient, such as cranberry, or see the full range.</p>
          <FilterLink className="btn btn-dark" href="/shop">
            See all products
          </FilterLink>
        </div>
      )}
    </>
  );
}
