"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type ComponentProps } from "react";
import { ProductCard, SampleNote } from "@/components/shop/ProductCard";
import { useShopText } from "@/components/shop/ShopText";
import type { ProductPage } from "@/data/shop";
import { fill, plural } from "@/i18n/fill";
import { readFilters, shopAddress, SORTS, type Category, type Filters } from "@/lib/catalogue";
import { api } from "@/lib/shop-client";
import { pageNumbers } from "../../../../../../server/src/shared/pages";

/** The API is asked once typing has paused for this long (a debounce), not at every letter. */
const TYPING_PAUSE_MS = 300;

const icon = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", "aria-hidden": true } as const;

/** Changes the address only. The list then asks the API for what matches. */
function FilterLink({ onPick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string; onPick?: () => void }) {
  return (
    <Link
      {...props}
      onNavigate={(e) => {
        e.preventDefault();
        window.history.pushState(null, "", props.href);
        onPick?.();
      }}
    />
  );
}

const showTop = () => document.getElementById("shop-list")?.scrollIntoView();

type Shown = { address: string; page: ProductPage };

/** The products for an address: `first` from the server, the rest from the API. The last list stays until the next one is here. */
function useProducts(filters: Filters, first: Shown | null) {
  const [got, setGot] = useState<Shown | null>(null);
  const [problem, setProblem] = useState<{ address: string; message: string } | null>(null);
  const address = shopAddress(filters);
  const ready = [got, first].find((s) => s?.address === address);
  const failed = problem?.address === address ? problem.message : "";
  const isMissing = !ready && !failed;
  useEffect(() => {
    if (!isMissing) return;
    let isWanted = true;
    const query = new URLSearchParams(address.split("?")[1]);
    api<ProductPage>("GET", `/products?${query}`).then(
      (page) => isWanted && setGot({ address, page }),
      (err: Error) => isWanted && setProblem({ address, message: err.message }),
    );
    // A newer search makes this answer too late.
    return () => {
      isWanted = false;
    };
  }, [address, isMissing]);
  return { list: (ready ?? got ?? first)?.page, isWaiting: isMissing, failed, retry: () => setProblem(null) };
}

export function Range({ categories, first }: { categories: Category[]; first: Shown | null }) {
  const { lang, t, to } = useShopText();
  const text = t.list;
  const filters = readFilters(Object.fromEntries(useSearchParams()));
  const { q, sort } = filters;
  const search = useRef<HTMLInputElement>(null);
  const order = useRef<HTMLSelectElement>(null);
  const timer = useRef<number>(undefined);
  const { list, isWaiting, failed, retry } = useProducts(filters, first);

  // A link or the Back button can change the filters too. Text being typed is left alone.
  useEffect(() => {
    if (search.current && search.current !== document.activeElement) search.current.value = q;
    if (order.current) order.current.value = sort;
  }, [q, sort]);

  const apply = () => {
    window.clearTimeout(timer.current);
    const { category } = readFilters(Object.fromEntries(new URLSearchParams(window.location.search)));
    // Replaced, not added, so Back doesn't step through every pause in typing.
    window.history.replaceState(null, "", to(shopAddress(readFilters({ category, q: search.current?.value, sort: order.current?.value }))));
  };
  const applySoon = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(apply, TYPING_PAUSE_MS);
  };

  // On a slow phone, typing can start before this code is here to hear it.
  const catchUp = useEffectEvent(() => {
    if (search.current === document.activeElement && search.current?.value.trim() !== q) applySoon();
  });
  useEffect(() => {
    catchUp();
    return () => window.clearTimeout(timer.current);
  }, []);

  const clear = () => {
    if (!search.current) return;
    search.current.value = "";
    search.current.focus();
    apply();
  };

  const toPage = (page: number) => ({ href: to(shopAddress({ ...filters, page })), onPick: showTop });
  return (
    <>
      <div className="shop-bar">
        <nav className="cats" aria-label={text.categories}>
          {[{ slug: "", name: text.all }, ...categories].map((c) => (
            <FilterLink key={c.slug} href={to(shopAddress({ ...filters, category: c.slug, page: 1 }))} aria-current={c.slug === filters.category ? "page" : undefined}>
              {c.name}
            </FilterLink>
          ))}
        </nav>
        <search>
          <form
            id="shop-find"
            action={to("/shop")}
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
            <input ref={search} id="shop-q" type="search" name="q" aria-label={text.search} placeholder={text.search} defaultValue={q} onChange={applySoon} maxLength={80} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
            <button type="button" aria-label={text.clear} title={text.clear} onClick={clear}>
              <svg {...icon}>
                <path d="m7 7 10 10M17 7 7 17" />
              </svg>
            </button>
          </form>
        </search>
      </div>
      <SampleNote products={list?.products ?? []} text={t.sample} />
      <div className="shop-listhead" id="shop-list">
        <p className="shop-count" role="status">
          {failed ? (
            failed
          ) : isWaiting || !list ? (
            q ? fill(text.searching, { q }) : t.loading
          ) : (
            <>
              {plural(lang, text.count, list.total)}
              {q && fill(text.countFor, { q })}
              {list.pages > 1 && fill(text.countPage, { page: list.page, pages: list.pages })}
            </>
          )}
        </p>
        <div className="shop-sort">
          <label htmlFor="shop-sort">{text.sortBy}</label>
          <select ref={order} id="shop-sort" form="shop-find" name="sort" defaultValue={sort} onChange={apply}>
            {SORTS.map((value) => (
              <option key={value} value={value}>
                {text.sorts[value]}
              </option>
            ))}
          </select>
          <svg {...icon}>
            <path d="m7 10 5 5 5-5" />
          </svg>
        </div>
      </div>
      {failed ? (
        <button className="btn" type="button" onClick={retry}>
          {t.tryAgain}
        </button>
      ) : !list ? null : list.total > 0 ? (
        <>
          <div className="grid shop-grid" aria-busy={isWaiting}>
            {list.products.map((p) => (
              <ProductCard key={p.slug} product={p} lang={lang} text={t.card} />
            ))}
          </div>
          {list.pages > 1 && (
            <nav className="shop-pages" aria-label={text.pages}>
              {list.page > 1 && <FilterLink {...toPage(list.page - 1)}>{text.previous}</FilterLink>}
              {pageNumbers(list).map((n, i) =>
                n ? (
                  <FilterLink key={n} {...toPage(n)} aria-label={fill(text.page, { n })} aria-current={n === list.page ? "page" : undefined}>
                    {n}
                  </FilterLink>
                ) : (
                  <span key={`gap ${i}`}>…</span>
                ),
              )}
              {list.page < list.pages && <FilterLink {...toPage(list.page + 1)}>{text.next}</FilterLink>}
            </nav>
          )}
        </>
      ) : (
        <div className="shop-empty" aria-busy={isWaiting}>
          <h2>{text.noneTitle}</h2>
          <p>{text.noneText}</p>
          <FilterLink className="btn btn-dark" href={to("/shop")}>
            {text.seeAll}
          </FilterLink>
        </div>
      )}
    </>
  );
}
