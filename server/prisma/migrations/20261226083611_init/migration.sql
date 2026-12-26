-- The store's private schema, closed to Supabase's public API roles in the same
-- way as `easytive` (db/migrations/0001_admin.sql). The app connects as the
-- table owner, which row level security does not apply to.
CREATE SCHEMA IF NOT EXISTS "shop";
REVOKE ALL ON SCHEMA "shop" FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA "shop" REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA "shop" REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;

-- CreateTable
CREATE TABLE "shop"."store_setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_setting_pkey" PRIMARY KEY ("key")
);

ALTER TABLE "shop"."store_setting" ENABLE ROW LEVEL SECURITY;

-- Prisma's own record of applied migrations. Absent in the temporary database
-- `prisma migrate dev` replays migrations in, hence IF EXISTS.
ALTER TABLE IF EXISTS "shop"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
