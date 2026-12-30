import type { Db } from "../../db.js";
import { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../middleware/errors.js";
import { pageOf, SHOP_PAGE_SIZE, skipped, type Asked } from "../../shared/pages.js";
import type { ProductBody, ShopQuery, STOCK_REASONS } from "./products.schema.js";

type Tx = Prisma.TransactionClient;

const parts = {
  category: { select: { slug: true, name: true } },
  variants: { where: { isActive: true }, orderBy: [{ position: "asc" }, { id: "asc" }] },
  images: { where: { isActive: true }, orderBy: [{ position: "asc" }, { id: "asc" }] },
} satisfies Prisma.ProductInclude;
type ProductRow = Prisma.ProductGetPayload<{ include: typeof parts }>;

const order = [{ position: "asc" }, { id: "asc" }] satisfies Prisma.ProductOrderByWithRelationInput[];
const notFound = (what: string) => new ApiError(404, "not_found", `${what} not found.`);

// ---- What the shop sees --------------------------------------------------------

type Availability = "in_stock" | "low" | "sold_out";
export const availability = (v: { stock: number; lowStockAt: number }): Availability => (v.stock === 0 ? "sold_out" : v.stock <= v.lowStockAt ? "low" : "in_stock");

/** A product is as available as its best pack. */
const best = (packs: Availability[]): Availability => (["in_stock", "low", "sold_out"] as const).find((a) => packs.includes(a)) ?? "sold_out";

/** Only what a visitor may know: no stock counts, drafts or internal fields. */
function toPublic(p: ProductRow) {
  const variants = p.variants.map((v) => ({ id: v.id, sku: v.sku, name: v.name, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, availability: availability(v) }));
  return {
    slug: p.slug,
    name: p.name,
    descriptor: p.descriptor,
    description: p.description,
    category: p.category,
    ingredients: p.ingredients as ProductBody["ingredients"],
    directions: p.directions,
    warnings: p.warnings,
    faqs: p.faqs as ProductBody["faqs"],
    hsnCode: p.hsnCode,
    fssaiLicence: p.fssaiLicence,
    manufacturer: p.manufacturer,
    countryOfOrigin: p.countryOfOrigin,
    shelfLife: p.shelfLife,
    isSample: p.isSample,
    updatedAt: p.updatedAt,
    availability: best(variants.map((v) => v.availability)),
    variants,
    images: p.images.map((i) => ({ src: `/media/${i.mediaKey}`, alt: i.alt || p.name })),
  };
}

const live = { isActive: true, isLive: true } satisfies Prisma.ProductWhereInput;

const cardParts = {
  variants: { where: { isActive: true }, select: { pricePaise: true, stock: true, lowStockAt: true } },
  images: { ...parts.images, take: 1 },
} satisfies Prisma.ProductInclude;

/** What a card in a list shows. The rest comes with the product's own page. */
async function cards(db: Db, where: { id: { in: string[] } } | { slug: { in: string[] } }) {
  const rows = await db.product.findMany({ where: { ...live, ...where }, include: cardParts });
  return rows.map((p) => {
    const prices = p.variants.map((v) => v.pricePaise);
    const [photo] = p.images;
    const card = {
      slug: p.slug,
      name: p.name,
      descriptor: p.descriptor,
      isSample: p.isSample,
      availability: best(p.variants.map(availability)),
      fromPaise: Math.min(...prices),
      pricesVary: new Set(prices).size > 1,
      image: photo ? { src: `/media/${photo.mediaKey}`, alt: photo.alt || p.name } : null,
    };
    return { id: p.id, slug: p.slug, card };
  });
}
type Found = Awaited<ReturnType<typeof cards>>;
const inOrder = (found: Found, key: "id" | "slug", wanted: string[]) => wanted.flatMap((w) => found.find((f) => f[key] === w)?.card ?? []);

/** Everything but letters and digits is a space, so "d mannose" finds "D-Mannose". */
const plain = (text: Prisma.Sql) => Prisma.sql`regexp_replace(lower(${text}), '[^[:alnum:]]+', ' ', 'g')`;

/** One page of the shop. Every word must be in the name, the line under it, the category or an ingredient. */
export async function listPublic(db: Db, { q, category, sort, page: asked, slugs }: ShopQuery) {
  if (slugs) {
    const products = inOrder(await cards(db, { slug: { in: slugs } }), "slug", [...new Set(slugs)]);
    return { products, ...pageOf(products.length, { page: 1, size: SHOP_PAGE_SIZE }), pages: 1 };
  }
  const text = Prisma.sql`concat_ws(' ', p.name, p.descriptor, c.name, (select string_agg(i ->> 'name', ' ') from jsonb_array_elements(p.ingredients) i))`;
  const found = Prisma.sql`
    from shop.product p join shop.category c on c.id = p.category_id
    where p.is_active and p.is_live
      ${category ? Prisma.sql`and c.slug = ${category}` : Prisma.empty}
      ${q ? Prisma.sql`and not exists (select from unnest(string_to_array(trim(${plain(Prisma.sql`${q}`)}), ' ')) w where strpos(${plain(text)}, w) = 0)` : Prisma.empty}`;
  const [count] = await db.$queryRaw<{ total: number }[]>`select count(*)::int as total ${found}`;
  const page = pageOf(count!.total, { page: asked, size: SHOP_PAGE_SIZE });
  const price = Prisma.sql`(select min(v.price_paise) from shop.product_variant v where v.product_id = p.id and v.is_active)`;
  const by = { featured: Prisma.empty, "price-low": Prisma.sql`${price},`, "price-high": Prisma.sql`${price} desc,` }[sort];
  const rows = await db.$queryRaw<{ id: string }[]>`select p.id::text ${found} order by ${by} p.position, p.id limit ${page.size} offset ${skipped(page)}`;
  const ids = rows.map((r) => r.id);
  return { products: inOrder(await cards(db, { id: { in: ids } }), "id", ids), ...page };
}

/** Categories with something on sale, in the order their first product has in the shop. */
export const publicCategories = (db: Db) => db.$queryRaw<{ slug: string; name: string }[]>`
  select c.slug, c.name from shop.category c join shop.product p on p.category_id = c.id
  where p.is_active and p.is_live group by c.id order by min(p.position), min(p.id::text)`;

/** For search engines: only the address and date of each real product. A sitemap holds 50,000 at most. */
export const sitemapProducts = (db: Db) => db.product.findMany({ where: { ...live, isSample: false }, orderBy: order, take: 40_000, select: { slug: true, updatedAt: true } });

export async function getPublic(db: Db, slug: string) {
  const product = await db.product.findFirst({ where: { ...live, slug }, include: parts });
  if (!product) throw notFound("Product");
  return toPublic(product);
}

// ---- Admin ---------------------------------------------------------------------

/** How many low packs are named. The rest are only counted. */
const NAMED = 10;

/** One page of products, with what the whole range needs: how many show in the shop, and packs running out, emptiest first. */
export async function listPage(db: Db, asked: Asked) {
  const low = { isActive: true, product: { isActive: true }, stock: { lte: db.productVariant.fields.lowStockAt } } satisfies Prisma.ProductVariantWhereInput;
  const [total, showing, lowTotal, lowPacks] = await Promise.all([
    db.product.count({ where: { isActive: true } }),
    db.product.count({ where: live }),
    db.productVariant.count({ where: low }),
    db.productVariant.findMany({ where: low, orderBy: [{ stock: "asc" }, { id: "asc" }], take: NAMED, select: { name: true, stock: true, product: { select: { name: true } } } }),
  ]);
  const page = pageOf(total, asked);
  const products = await db.product.findMany({ where: { isActive: true }, include: parts, orderBy: order, skip: skipped(page), take: page.size });
  return { products, ...page, showing, lowTotal, low: lowPacks.map((v) => ({ product: v.product.name, pack: v.name, stock: v.stock })) };
}

/** The names in use, to suggest while typing one. */
export const categoryNames = async (db: Db) =>
  (await db.category.findMany({ where: { products: { some: { isActive: true } } }, orderBy: { name: "asc" }, select: { name: true } })).map((c) => c.name);

export async function getOne(db: Db | Tx, id: string): Promise<ProductRow> {
  const product = await db.product.findFirst({ where: { id, isActive: true }, include: parts });
  if (!product) throw notFound("Product");
  return product;
}

const slugify = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "product";

/** "name", else "name-2", "name-3"… Deleted products keep theirs, so an old link never shows something else. */
async function freeSlug(tx: Tx, name: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set((await tx.product.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((p) => p.slug));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** Categories are made by typing a new name on a product. */
async function categoryId(tx: Tx, name: string): Promise<string> {
  const slug = slugify(name);
  const { id } = await tx.category.upsert({ where: { slug }, create: { slug, name }, update: { isActive: true }, select: { id: true } });
  return id;
}

async function checkSkus(tx: Tx, variants: ProductBody["variants"]): Promise<void> {
  const owners = await tx.productVariant.findMany({ where: { sku: { in: variants.map((v) => v.sku) } }, select: { id: true, sku: true } });
  const clash = owners.find((o) => variants.find((v) => v.sku === o.sku)?.id !== o.id);
  if (clash) throw new ApiError(409, "sku_taken", `The SKU ${clash.sku} is already used, perhaps by a deleted pack.`);
}

/** The product's own columns: packs and category are saved separately. */
function fields(body: ProductBody) {
  const { variants, category, ...columns } = body;
  void variants;
  void category;
  return columns;
}

export async function createProduct(db: Db, body: ProductBody, actorId: string) {
  return db.$transaction(async (tx) => {
    if (body.variants.some((v) => v.id)) throw new ApiError(400, "unknown_pack", "A new product cannot contain an existing pack.");
    await checkSkus(tx, body.variants);
    const { id } = await tx.product.create({
      data: {
        ...fields(body),
        slug: await freeSlug(tx, body.name),
        categoryId: await categoryId(tx, body.category),
        updatedBy: actorId,
        variants: { create: body.variants.map((v, position) => ({ ...v, position })) },
      },
    });
    return getOne(tx, id);
  });
}

export async function updateProduct(db: Db, id: string, body: ProductBody, actorId: string) {
  return db.$transaction(async (tx) => {
    const current = await getOne(tx, id);
    const mine = new Set(current.variants.map((v) => v.id));
    if (body.variants.some((v) => v.id && !mine.has(v.id))) throw new ApiError(400, "unknown_pack", "That pack does not belong to this product.");
    await checkSkus(tx, body.variants);

    const kept = body.variants.flatMap((v) => v.id ?? []);
    await tx.productVariant.updateMany({ where: { productId: id, isActive: true, id: { notIn: kept } }, data: { isActive: false } });
    for (const [position, { id: variantId, ...data }] of body.variants.entries()) {
      if (variantId) await tx.productVariant.update({ where: { id: variantId }, data: { ...data, position } });
      else await tx.productVariant.create({ data: { ...data, position, productId: id } });
    }
    await tx.product.update({ where: { id }, data: { ...fields(body), categoryId: await categoryId(tx, body.category), updatedBy: actorId } });
    return getOne(tx, id);
  });
}

/** Shows it in the shop or hides it, and changes nothing else. */
export async function setLive(db: Db, id: string, isLive: boolean, actorId: string): Promise<void> {
  const { count } = await db.product.updateMany({ where: { id, isActive: true }, data: { isLive, updatedBy: actorId } });
  if (!count) throw notFound("Product");
}

export async function deleteProduct(db: Db, id: string, actorId: string): Promise<void> {
  const { count } = await db.product.updateMany({ where: { id, isActive: true }, data: { isActive: false, updatedBy: actorId } });
  if (!count) throw notFound("Product");
}

export async function addImage(db: Db, productId: string, image: { mediaKey: string; alt: string }) {
  await getOne(db, productId);
  const position = await db.productImage.count({ where: { productId } });
  return db.productImage.create({ data: { ...image, productId, position }, select: { id: true, mediaKey: true, alt: true } });
}

export async function deleteImage(db: Db, id: string): Promise<void> {
  const { count } = await db.productImage.updateMany({ where: { id, isActive: true }, data: { isActive: false } });
  if (!count) throw notFound("Photo");
}

type StockChange = { delta: number; reason: (typeof STOCK_REASONS)[number]; note: string };

/** Adds (or, with a negative delta, removes) stock and records it. Never goes below zero, however many run at once. */
export async function changeStock(db: Db, variantId: string, { delta, reason, note }: StockChange, actorId: string): Promise<number> {
  return db.$transaction(async (tx) => {
    // The check and the change are one statement, so nothing can slip in between.
    const { count } = await tx.productVariant.updateMany({
      where: { id: variantId, isActive: true, stock: { gte: Math.max(0, -delta) } },
      data: { stock: { increment: delta } },
    });
    const variant = await tx.productVariant.findFirst({ where: { id: variantId, isActive: true }, select: { stock: true } });
    if (!variant) throw notFound("Pack");
    if (!count) throw new ApiError(409, "not_enough_stock", `Only ${variant.stock} in stock.`);
    await tx.stockMovement.create({ data: { variantId, delta, stockAfter: variant.stock, reason, note, actorId } });
    return variant.stock;
  });
}

type Movement = { id: string; pack: string; delta: number; stockAfter: number; reason: string; note: string; createdAt: Date; by: string | null };

/** Stock changes to a product's packs, deleted packs included, latest first, a page at a time. */
export async function listStockChanges(db: Db, productId: string, asked: Asked) {
  await getOne(db, productId);
  const page = pageOf(await db.stockMovement.count({ where: { isActive: true, variant: { productId } } }), asked);
  const movements = await db.$queryRaw<Movement[]>`
    select m.id::text, v.name as pack, m.delta, m.stock_after as "stockAfter", m.reason, m.note, m.created_at as "createdAt", u.email as by
    from shop.stock_movement m
    join shop.product_variant v on v.id = m.variant_id
    left join easytive.admin_users u on u.id = m.actor_id
    where v.product_id = ${productId}::uuid and m.is_active
    order by m.created_at desc, m.id desc
    limit ${page.size} offset ${skipped(page)}`;
  return { movements, ...page };
}
