-- AlterTable
ALTER TABLE "order" ADD COLUMN     "courier" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tracking_number" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "refund_id" TEXT NOT NULL DEFAULT '';

ALTER TABLE "shop"."order"
    DROP CONSTRAINT "order_status_check",
    DROP CONSTRAINT "order_payment_status_check",
    DROP CONSTRAINT "order_confirmed_check",
    ADD CONSTRAINT "order_status_check" CHECK ("status" IN ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'expired', 'cancelled')),
    ADD CONSTRAINT "order_payment_status_check" CHECK ("payment_status" IN ('unpaid', 'paid', 'refund_due', 'refunded')),
    ADD CONSTRAINT "order_confirmed_check" CHECK ("status" NOT IN ('confirmed', 'packed', 'shipped', 'delivered') OR ("holds_stock" AND "confirmed_at" IS NOT NULL)),
    ADD CONSTRAINT "order_shipped_check" CHECK ("status" NOT IN ('shipped', 'delivered') OR "courier" <> '');

ALTER TABLE "shop"."payment"
    DROP CONSTRAINT "payment_status_check",
    ADD CONSTRAINT "payment_status_check" CHECK ("status" IN ('created', 'captured', 'refund_due', 'refunded'));
