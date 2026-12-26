// The shop's product types and list rules. Kept free of server imports so pages,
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
export type Filters = { category: string; q: string; sort: Sort };

/** Filters from the page address, which anyone can edit. */
export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const one = (key: string) => (typeof params[key] === "string" ? params[key].trim() : "");
  const sort = one("sort");
  return { category: one("category"), q: one("q").slice(0, 80), sort: Object.hasOwn(SORTS, sort) ? (sort as Sort) : "featured" };
}

export const lowestPrice = (p: Product) => Math.min(...p.variants.map((v) => v.pricePaise));

const simple = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");

export function filterProducts(products: Product[], { category, q, sort }: Filters): Product[] {
  const words = simple(q).split(" ").filter(Boolean);
  const found = products.filter((p) => {
    if (category && p.category.slug !== category) return false;
    const text = simple([p.name, p.descriptor, p.category.name, ...p.ingredients.map((i) => i.name)].join(" "));
    return words.every((w) => text.includes(w));
  });
  if (sort === "featured") return found;
  const direction = sort === "price-low" ? 1 : -1;
  return found.sort((a, b) => direction * (lowestPrice(a) - lowestPrice(b)));
}

export function categoriesOf(products: Product[]): Category[] {
  return [...new Map(products.map((p) => [p.category.slug, p.category])).values()];
}
