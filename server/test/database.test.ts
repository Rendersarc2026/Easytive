import { spawnSync } from "node:child_process";
import { afterAll, describe, expect, test } from "vitest";
import { createDb } from "../src/db.js";

const db = createDb(process.env.DATABASE_URL!);
afterAll(() => db.$disconnect());

describe("shop schema", () => {
  test("every table has row level security on", async () => {
    const tables = await db.$queryRaw<{ name: string; rls: boolean }[]>`
      select c.relname as name, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'shop' and c.relkind in ('r', 'p')`;
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(["store_setting", "_prisma_migrations"]));
    expect(tables.filter((t) => !t.rls)).toEqual([]);
  });

  test("the public Supabase roles can reach nothing in it", async () => {
    const reachable = await db.$queryRaw<unknown[]>`
      select r.rolname, c.relname
      from pg_roles r, pg_class c join pg_namespace n on n.oid = c.relnamespace
      where r.rolname in ('anon', 'authenticated') and n.nspname = 'shop' and c.relkind in ('r', 'p')
        and has_table_privilege(r.oid, c.oid, 'select, insert, update, delete')`;
    const usage = await db.$queryRaw<{ ok: boolean }[]>`
      select has_schema_privilege(r.oid, 'shop', 'usage') as ok from pg_roles r where r.rolname in ('anon', 'authenticated')`;
    expect(reachable).toEqual([]);
    expect(usage).toEqual([{ ok: false }, { ok: false }]);
  });

  test("a table added later is locked down for those roles by default", async () => {
    const granted = await db
      .$transaction(async (tx) => {
        await tx.$executeRaw`create table shop.probe (id int)`;
        const [row] = await tx.$queryRaw<{ ok: boolean }[]>`select has_table_privilege('anon', 'shop.probe', 'select') as ok`;
        throw Object.assign(new Error("roll back"), { granted: row!.ok });
      })
      .catch((err: { granted?: boolean }) => err.granted);
    expect(granted).toBe(false);
  });

  test("Prisma created nothing outside shop", async () => {
    const stray = await db.$queryRaw<unknown[]>`
      select schemaname, tablename from pg_tables
      where tablename = '_prisma_migrations' and schemaname <> 'shop' or schemaname = 'public'`;
    expect(stray).toEqual([]);
  });
});

test("settings are stored and read back as JSON", async () => {
  const key = `test.${crypto.randomUUID()}`;
  await db.storeSetting.create({ data: { key, value: { enabled: false, feePaise: 4900 } } });
  const row = await db.storeSetting.findFirst({ where: { key, isActive: true } });
  expect(row?.value).toEqual({ enabled: false, feePaise: 4900 });
  await db.storeSetting.update({ where: { key }, data: { isActive: false } });
});

test("the Prisma CLI refuses a remote database", () => {
  const run = spawnSync("npx", ["prisma", "migrate", "status"], {
    env: { ...process.env, DATABASE_URL: "postgresql://u:s3cret@db.example.com:5432/easytive_dev" },
    encoding: "utf8",
  });
  const output = run.stdout + run.stderr;
  expect(run.status).not.toBe(0);
  expect(output).toMatch(/Refusing to start/);
  expect(output).not.toContain("s3cret");
}, 20_000);

test("times are stored as the moment they were, whatever time zone the server keeps", async () => {
  const moment = new Date("2026-06-01T12:00:00Z");
  const { id } = await db.coupon.create({ data: { code: `T${Date.now()}`, kind: "fixed", value: 100, startsAt: moment } });
  const [row] = await db.$queryRaw<{ epoch: number }[]>`select extract(epoch from starts_at)::float8 as epoch from shop.coupon where id = ${id}::uuid`;
  expect(row!.epoch * 1000).toBe(moment.getTime());
});
