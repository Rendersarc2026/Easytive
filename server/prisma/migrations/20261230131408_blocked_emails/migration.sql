-- CreateTable
CREATE TABLE "blocked_email" (
    "email" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_email_pkey" PRIMARY KEY ("email")
);

ALTER TABLE "shop"."blocked_email"
    ADD CONSTRAINT "blocked_email_lower_check" CHECK ("email" = lower("email"));
ALTER TABLE "shop"."blocked_email" ENABLE ROW LEVEL SECURITY;
