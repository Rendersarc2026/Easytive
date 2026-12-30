import type { Db } from "../src/db.js";

// SAMPLE PRODUCTS, for development only. Names, descriptors and ingredients are
// read off the client's jar picture; prices and stock are made up. Doses are
// blank because the client has not supplied them. The names have not been
// cleared by the regulatory adviser (docs/ecommerce-development-plan.md, 2.2).

const samples = [
  { slug: "kidney-stone", name: "Kidney Stone", descriptor: "Kidney and Urinary Support", category: ["kidney", "Kidney"], ingredients: ["Magnesium citrate", "Phyllanthus", "Probiotic"], price: 1199, stock: 60 },
  { slug: "uti", name: "UTI", descriptor: "Urinary Tract Support", category: ["urinary", "Urinary"], ingredients: ["Cranberry", "D-Mannose", "Prebiotic and probiotic"], price: 1099, stock: 45 },
  { slug: "uric-acid", name: "Uric Acid", descriptor: "Healthy Uric Acid Support", category: ["kidney", "Kidney"], ingredients: ["Tart cherry", "Quercetin"], price: 999, stock: 6 },
  { slug: "sleep", name: "Sleep", descriptor: "Night Rest Support", category: ["night", "Night"], ingredients: ["Magnesium glycinate", "Melatonin"], price: 899, stock: 30 },
  { slug: "prostate", name: "Prostate", descriptor: "Men’s Prostate Support", category: ["men", "Men"], ingredients: ["Pumpkin seed", "Beta-sitosterol", "Lycopene"], price: 1349, stock: 0 },
] as const;

/** Adds any sample product that is missing. Existing ones, edited or deleted, are left alone. */
export async function seed(db: Db): Promise<number> {
  let added = 0;
  // A code to try at checkout. Admins get their own coupon screen in Phase 4.
  await db.coupon.upsert({ where: { code: "TEST10" }, create: { code: "TEST10", kind: "percent", value: 10 }, update: {} });
  for (const [position, s] of samples.entries()) {
    if (await db.product.findUnique({ where: { slug: s.slug } })) continue;
    const [categorySlug, categoryName] = s.category;
    await db.product.create({
      data: {
        slug: s.slug,
        name: s.name,
        descriptor: s.descriptor,
        description: "Sample text. The real description will come from Easytive.",
        ingredients: s.ingredients.map((name) => ({ name, dose: "" })),
        directions: "Sample text. Follow the directions on the pack.",
        warnings: "Not for medicinal use. Keep out of reach of children. Speak to your doctor before use if you are pregnant, breastfeeding or taking medicines.",
        isLive: true,
        isSample: true,
        position,
        category: { connectOrCreate: { where: { slug: categorySlug }, create: { slug: categorySlug, name: categoryName, position } } },
        variants: {
          create: {
            sku: `SAMPLE-${s.slug.toUpperCase()}-60`,
            name: "60 capsules",
            pricePaise: s.price * 100,
            mrpPaise: s.price * 100,
            stock: s.stock,
            ...(s.stock > 0 && { movements: { create: { delta: s.stock, stockAfter: s.stock, reason: "received", note: "Sample stock" } } }),
          },
        },
      },
    });
    added += 1;
  }
  return added;
}
