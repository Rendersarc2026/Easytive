import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";

export type Db = PrismaClient;

// UTC because Prisma's adapter drops the offset from every time it reads or
// writes. On a server set to India time they would all be 5½ hours out.
export const createDb = (url: string): Db =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString: url, connectionTimeoutMillis: 5_000, options: "-c TimeZone=UTC" }, { schema: "shop" }) });
