-- AlterEnum
ALTER TYPE "translation"."RequestStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_COMPLETED' AFTER 'COMPLETED';

-- AlterEnum
ALTER TYPE "translation"."BlockStatus" ADD VALUE IF NOT EXISTS 'TRANSLATING' AFTER 'PENDING';
ALTER TYPE "translation"."BlockStatus" ADD VALUE IF NOT EXISTS 'FAILED' AFTER 'DONE';
ALTER TYPE "translation"."BlockStatus" ADD VALUE IF NOT EXISTS 'CANCELED' AFTER 'FAILED';

-- CreateEnum
CREATE TYPE "translation"."WaitingFor" AS ENUM ('none', 'engine_capacity', 'engine_unavailable');

-- AlterTable
ALTER TABLE "translation"."request" ADD COLUMN "waiting_for" "translation"."WaitingFor" NOT NULL DEFAULT 'none';

-- AlterTable
ALTER TABLE "translation"."block" ADD COLUMN "items" JSONB;

-- CreateIndex
CREATE INDEX "engine_call_updated_at_idx" ON "operations"."engine_call"("updated_at");
