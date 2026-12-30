-- AlterTable
ALTER TABLE "order" ADD COLUMN     "emailing_at" TIMESTAMPTZ(6),
ADD COLUMN     "request_id" TEXT;
