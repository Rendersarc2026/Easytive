import request from "supertest";
import { afterAll, expect, test } from "vitest";
import { seed } from "../prisma/seed-data.js";
import { app, db } from "./helpers.js";

afterAll(() => db.$disconnect());
const samples = async () =>
  ((await request(app).get("/api/v1/products")).body.products as { slug: string; name: string; isSample: boolean; ingredients: { dose: string }[] }[]).filter((p) => p.isSample);

test("adds the five jars, all marked as samples, with no invented doses", async () => {
  await seed(db);
  const list = await samples();
  expect(list.map((p) => p.name)).toEqual(["Kidney Stone", "UTI", "Uric Acid", "Sleep", "Prostate"]);
  expect(list.flatMap((p) => p.ingredients).every((i) => i.dose === "")).toBe(true);
});

test("running it again changes nothing: no copies, no lost edits, no extra stock", async () => {
  await seed(db);
  const uti = await db.product.findUniqueOrThrow({ where: { slug: "uti" }, include: { variants: true } });
  await db.product.update({ where: { id: uti.id }, data: { directions: "Edited in admin" } });
  await seed(db);
  const after = await db.product.findUniqueOrThrow({ where: { slug: "uti" }, include: { variants: { include: { movements: true } } } });
  expect(after.directions).toBe("Edited in admin");
  expect(after.variants).toHaveLength(1);
  expect(after.variants[0]!.stock).toBe(uti.variants[0]!.stock);
  expect(await samples()).toHaveLength(5);
  await db.product.update({ where: { id: uti.id }, data: { directions: uti.directions } });
});
