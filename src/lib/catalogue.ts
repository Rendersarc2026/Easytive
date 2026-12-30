// The shop's product types and the filters in its address. Kept free of server imports so pages,
// client components and tests can share it. The API that sends this shape is
// server/src/modules/products.

export type Availability = "in_stock" | "low" | "sold_out";
export type Variant = { id: string; sku: string; name: string; pricePaise: number; mrpPaise: number; availability: Availability };
export type Category = { slug: string; name: string };
export type Product = {
  slug: string;
  name: string;
  descriptor: string;
  description: string;
  category: Category;
  ingredients: { name: string; dose: string }[];
  directions: string;
  warnings: string;
  faqs: { question: string; answer: string }[];
  hsnCode: string | null;
  fssaiLicence: string | null;
  manufacturer: string;
  countryOfOrigin: string;
  shelfLife: string;
  isSample: boolean;
  updatedAt: string;
  availability: Availability;
  variants: Variant[];
  images: { src: string; alt: string }[];
};

export const AVAILABILITY_TEXT: Record<Availability, string> = { in_stock: "In stock", low: "Only a few left", sold_out: "Sold out" };

/** 119900 → "Rs. 1,199"; paise are shown only when there are any. */
export function formatPaise(paise: number): string {
  const digits = paise % 100 ? 2 : 0;
  return `Rs. ${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export const SORTS = { featured: "Featured", "price-low": "Price, low to high", "price-high": "Price, high to low" } as const;
export type Sort = keyof typeof SORTS;
export type Filters = { category: string; q: string; sort: Sort; page: number };

/** A product as lists show it. The rest comes with its own page. */
export type ProductCard = Pick<Product, "slug" | "name" | "descriptor" | "isSample" | "availability"> & {
  fromPaise: number;
  pricesVary: boolean;
  image: { src: string; alt: string } | null;
};

/** Filters from the page address, which anyone can edit. */
export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => (typeof params[key] === "string" ? params[key].trim() : "");
  const sort = one("sort");
  const category = one("category");
  return {
    category: /^[a-z0-9]+(-[a-z0-9]+)*$/.test(category) ? category.slice(0, 140) : "",
    q: one("q").slice(0, 80).trim(),
    sort: Object.hasOwn(SORTS, sort) ? (sort as Sort) : "featured",
    page: /^[1-9]\d{0,4}$/.test(one("page")) ? Number(one("page")) : 1,
  };
}

/** The shop's address for these filters, without what is left at its usual value. */
export function shopAddress({ category, q, sort, page }: Filters): string {
  const query = new URLSearchParams();
  if (category) query.set("category", category);
  if (q) query.set("q", q);
  if (sort !== "featured") query.set("sort", sort);
  if (page > 1) query.set("page", String(page));
  return `/shop${query.size ? `?${query}` : ""}`;
}
