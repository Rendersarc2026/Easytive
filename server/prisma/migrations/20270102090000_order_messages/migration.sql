-- CreateTable
CREATE TABLE "message_log" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'email',
    "kind" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "due_at" TIMESTAMPTZ(6) NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "claimed_at" TIMESTAMPTZ(6),
    "sent_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "message_log_order_id_idx" ON "message_log"("order_id");

-- CreateIndex
CREATE INDEX "message_log_status_due_at_idx" ON "message_log"("status", "due_at");

-- AddForeignKey
ALTER TABLE "message_log" ADD CONSTRAINT "message_log_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "shop"."message_log"
    ADD CONSTRAINT "message_log_status_check" CHECK ("status" IN ('waiting', 'sending', 'sent', 'failed', 'dropped')),
    ADD CONSTRAINT "message_log_sending_check" CHECK ("status" <> 'sending' OR "claimed_at" IS NOT NULL),
    ADD CONSTRAINT "message_log_sent_check" CHECK ("status" <> 'sent' OR "sent_at" IS NOT NULL);
ALTER TABLE "shop"."message_log" ENABLE ROW LEVEL SECURITY;

-- The confirmations so far, and any still owed, move into the log.
INSERT INTO "shop"."message_log" ("id", "order_id", "kind", "status", "due_at", "tries", "sent_at", "created_at")
SELECT gen_random_uuid(), "id", 'confirmed', CASE WHEN "emailed_at" IS NULL THEN 'waiting' ELSE 'sent' END, "confirmed_at", CASE WHEN "emailed_at" IS NULL THEN 0 ELSE 1 END, "emailed_at", "confirmed_at"
FROM "shop"."order"
WHERE "confirmed_at" IS NOT NULL
  AND ("emailed_at" IS NOT NULL OR ("status" IN ('confirmed', 'packed', 'shipped', 'delivered') AND "confirmed_at" > now() - interval '3 days'));

-- AlterTable
ALTER TABLE "order" DROP COLUMN "emailed_at", DROP COLUMN "emailing_at";

-- refund_failed: the bank sent a refund back. paid_back: then sent by hand.
ALTER TABLE "shop"."payment"
    DROP CONSTRAINT "payment_status_check",
    ADD CONSTRAINT "payment_status_check" CHECK ("status" IN ('created', 'captured', 'refund_due', 'refunded', 'refund_failed', 'paid_back'));
