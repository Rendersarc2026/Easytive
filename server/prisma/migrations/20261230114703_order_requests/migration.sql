-- AlterTable
ALTER TABLE "order" ADD COLUMN     "delivered_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "order_request" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "answer" TEXT NOT NULL DEFAULT '',
    "actor_id" UUID,
    "answered_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_request_order_id_kind_key" ON "order_request"("order_id", "kind");

-- AddForeignKey
ALTER TABLE "order_request" ADD CONSTRAINT "order_request_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "shop"."order_request"
    ADD CONSTRAINT "order_request_kind_check" CHECK ("kind" IN ('cancel', 'return')),
    ADD CONSTRAINT "order_request_status_check" CHECK ("status" IN ('open', 'accepted', 'declined') AND ("status" = 'open') = ("answered_at" IS NULL)),
    ADD CONSTRAINT "order_request_reason_check" CHECK (length("reason") BETWEEN 1 AND 500 AND length("answer") <= 500);
ALTER TABLE "shop"."order_request" ENABLE ROW LEVEL SECURITY;

UPDATE "shop"."order" o
SET "delivered_at" = (SELECT max(e."created_at") FROM "shop"."order_event" e WHERE e."order_id" = o."id" AND e."type" = 'delivered')
WHERE o."status" = 'delivered';

ALTER TABLE "shop"."order"
    DROP CONSTRAINT "order_status_check",
    DROP CONSTRAINT "order_shipped_check",
    ADD CONSTRAINT "order_status_check" CHECK ("status" IN ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'returned', 'expired', 'cancelled')),
    ADD CONSTRAINT "order_shipped_check" CHECK ("status" NOT IN ('shipped', 'delivered', 'returned') OR "courier" <> ''),
    ADD CONSTRAINT "order_delivered_check" CHECK ("status" NOT IN ('delivered', 'returned') OR "delivered_at" IS NOT NULL);
