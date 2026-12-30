-- CreateTable
CREATE TABLE "order" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "access_key" TEXT NOT NULL,
    "customer_id" UUID,
    "cart_id" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "method" TEXT NOT NULL,
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "holds_stock" BOOLEAN NOT NULL DEFAULT true,
    "hold_expires_at" TIMESTAMPTZ(6),
    "email" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "line1" TEXT NOT NULL,
    "line2" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL,
    "state_code" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "subtotal_paise" INTEGER NOT NULL,
    "discount_paise" INTEGER NOT NULL,
    "shipping_paise" INTEGER NOT NULL,
    "cod_fee_paise" INTEGER NOT NULL,
    "total_paise" INTEGER NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "emailed_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item" (
    "order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "pack_name" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "hsn_code" TEXT,
    "gst_percent" INTEGER,
    "is_sample" BOOLEAN NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_paise" INTEGER NOT NULL,
    "discount_paise" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "order_item_pkey" PRIMARY KEY ("order_id","variant_id")
);

-- CreateTable
CREATE TABLE "order_event" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "actor_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_order_id" TEXT,
    "provider_payment_id" TEXT,
    "amount_paise" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'created',
    "method" TEXT NOT NULL DEFAULT '',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_event" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "min_subtotal_paise" INTEGER NOT NULL DEFAULT 0,
    "max_discount_paise" INTEGER,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "max_uses" INTEGER,
    "max_uses_per_email" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_redemption" (
    "order_id" UUID NOT NULL,
    "coupon_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_redemption_pkey" PRIMARY KEY ("order_id")
);

-- CreateTable
CREATE TABLE "invoice" (
    "order_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "series" TEXT NOT NULL,
    "financial_year" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "seller" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_pkey" PRIMARY KEY ("order_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_number_key" ON "order"("number");

-- CreateIndex
CREATE INDEX "order_customer_id_idx" ON "order"("customer_id");

-- CreateIndex
CREATE INDEX "order_cart_id_idx" ON "order"("cart_id");

-- CreateIndex
CREATE INDEX "order_status_hold_expires_at_idx" ON "order"("status", "hold_expires_at");

-- CreateIndex
CREATE INDEX "order_item_variant_id_idx" ON "order_item"("variant_id");

-- CreateIndex
CREATE INDEX "order_event_order_id_created_at_idx" ON "order_event"("order_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_order_id_idx" ON "payment"("order_id");

-- CreateIndex
CREATE INDEX "payment_provider_order_id_idx" ON "payment"("provider_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_provider_provider_payment_id_key" ON "payment"("provider", "provider_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupon_code_key" ON "coupon"("code");

-- CreateIndex
CREATE INDEX "coupon_redemption_coupon_id_email_idx" ON "coupon_redemption"("coupon_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_number_key" ON "invoice"("number");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_series_financial_year_sequence_key" ON "invoice"("series", "financial_year", "sequence");

-- AddForeignKey
ALTER TABLE "order" ADD CONSTRAINT "order_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order" ADD CONSTRAINT "order_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "cart"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemption" ADD CONSTRAINT "coupon_redemption_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemption" ADD CONSTRAINT "coupon_redemption_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Written by hand from here: rules Prisma cannot express, and the lock-down.
ALTER SEQUENCE "shop"."order_number_seq" RESTART WITH 10001;

ALTER TABLE "shop"."stock_movement" DROP CONSTRAINT "stock_movement_reason_check";
ALTER TABLE "shop"."stock_movement" ADD CONSTRAINT "stock_movement_reason_check"
    CHECK ("reason" IN ('received', 'correction', 'damaged', 'returned', 'ordered', 'released'));

ALTER TABLE "shop"."order"
    ADD CONSTRAINT "order_status_check" CHECK ("status" IN ('pending', 'confirmed', 'expired', 'cancelled')),
    ADD CONSTRAINT "order_method_check" CHECK ("method" IN ('razorpay', 'cod')),
    ADD CONSTRAINT "order_payment_status_check" CHECK ("payment_status" IN ('unpaid', 'paid', 'refund_due')),
    ADD CONSTRAINT "order_amounts_check" CHECK (
        "subtotal_paise" > 0 AND "discount_paise" BETWEEN 0 AND "subtotal_paise" AND "shipping_paise" >= 0 AND "cod_fee_paise" >= 0
        AND "total_paise" = "subtotal_paise" - "discount_paise" + "shipping_paise" + "cod_fee_paise" AND "total_paise" > 0),
    -- A pending order always holds stock, and always until some time.
    ADD CONSTRAINT "order_pending_check" CHECK ("status" <> 'pending' OR ("holds_stock" AND "hold_expires_at" IS NOT NULL)),
    ADD CONSTRAINT "order_confirmed_check" CHECK ("status" <> 'confirmed' OR ("holds_stock" AND "confirmed_at" IS NOT NULL)),
    ADD CONSTRAINT "order_access_key_check" CHECK ("access_key" ~ '^[A-Za-z0-9_-]{43}$'),
    ADD CONSTRAINT "order_phone_check" CHECK ("phone" ~ '^[6-9][0-9]{9}$'),
    ADD CONSTRAINT "order_pincode_check" CHECK ("pincode" ~ '^[1-9][0-9]{5}$');
-- One bag, one order being paid for.
CREATE UNIQUE INDEX "order_one_pending_per_cart" ON "shop"."order" ("cart_id") WHERE "status" = 'pending';
CREATE INDEX "order_email_owed_idx" ON "shop"."order" ("confirmed_at") WHERE "status" = 'confirmed' AND "emailed_at" IS NULL;

ALTER TABLE "shop"."order_item" ADD CONSTRAINT "order_item_check"
    CHECK ("quantity" BETWEEN 1 AND 10 AND "unit_price_paise" > 0 AND "discount_paise" BETWEEN 0 AND "quantity" * "unit_price_paise");
ALTER TABLE "shop"."payment"
    ADD CONSTRAINT "payment_status_check" CHECK ("status" IN ('created', 'captured', 'refund_due')),
    ADD CONSTRAINT "payment_amount_check" CHECK ("amount_paise" > 0);
-- However many times it is reported, an order is paid for once.
CREATE UNIQUE INDEX "payment_one_captured_per_order" ON "shop"."payment" ("order_id") WHERE "status" = 'captured';
ALTER TABLE "shop"."coupon"
    ADD CONSTRAINT "coupon_code_check" CHECK ("code" ~ '^[A-Z0-9]{3,24}$'),
    ADD CONSTRAINT "coupon_value_check" CHECK ("value" > 0 AND ("kind" = 'fixed' OR ("kind" = 'percent' AND "value" <= 100))),
    ADD CONSTRAINT "coupon_limits_check" CHECK ("min_subtotal_paise" >= 0 AND "max_discount_paise" > 0 AND "max_uses" > 0 AND "max_uses_per_email" > 0);
ALTER TABLE "shop"."invoice" ADD CONSTRAINT "invoice_check" CHECK ("series" IN ('real', 'sample') AND "sequence" > 0 AND length("number") <= 16);

ALTER TABLE "shop"."order" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."order_item" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."order_event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."webhook_event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."coupon" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."coupon_redemption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shop"."invoice" ENABLE ROW LEVEL SECURITY;
