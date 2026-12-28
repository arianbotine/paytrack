-- CreateEnum
CREATE TYPE "RecurrenceAccountType" AS ENUM ('PAYABLE', 'RECEIVABLE');

-- CreateEnum
CREATE TYPE "RecurrenceFrequency" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'BIMONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL');

-- CreateEnum
CREATE TYPE "RecurrenceEndType" AS ENUM ('INDEFINITE', 'END_OF_YEAR', 'UNTIL_MONTH', 'OCCURRENCE_COUNT');

-- CreateEnum
CREATE TYPE "RecurrenceStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- AlterTable
ALTER TABLE "payables" ADD COLUMN "recurrence_id" TEXT,
ADD COLUMN "recurrence_occurrence_index" INTEGER;

-- AlterTable
ALTER TABLE "receivables" ADD COLUMN "recurrence_id" TEXT,
ADD COLUMN "recurrence_occurrence_index" INTEGER;

-- CreateTable
CREATE TABLE "account_recurrences" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "account_type" "RecurrenceAccountType" NOT NULL,
    "vendor_id" TEXT,
    "customer_id" TEXT,
    "category_id" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "notes" TEXT,
    "frequency" "RecurrenceFrequency" NOT NULL,
    "end_type" "RecurrenceEndType" NOT NULL,
    "end_month" INTEGER,
    "end_year" INTEGER,
    "max_occurrences" INTEGER,
    "anchor_day" INTEGER NOT NULL,
    "start_due_date" DATE NOT NULL,
    "status" "RecurrenceStatus" NOT NULL DEFAULT 'ACTIVE',
    "cancelled_at" TIMESTAMP(3),
    "generated_count" INTEGER NOT NULL DEFAULT 0,
    "last_generated_due_date" DATE,
    "next_occurrence_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_recurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_recurrence_tags" (
    "recurrence_id" TEXT NOT NULL,
    "tag_id" TEXT NOT NULL,

    CONSTRAINT "account_recurrence_tags_pkey" PRIMARY KEY ("recurrence_id","tag_id")
);

-- CreateIndex
CREATE INDEX "account_recurrences_organization_id_account_type_status_idx" ON "account_recurrences"("organization_id", "account_type", "status");

-- CreateIndex
CREATE INDEX "account_recurrences_organization_id_status_end_type_next_oc_idx" ON "account_recurrences"("organization_id", "status", "end_type", "next_occurrence_date");

-- CreateIndex
CREATE INDEX "account_recurrences_vendor_id_idx" ON "account_recurrences"("vendor_id");

-- CreateIndex
CREATE INDEX "account_recurrences_customer_id_idx" ON "account_recurrences"("customer_id");

-- CreateIndex
CREATE INDEX "account_recurrences_category_id_idx" ON "account_recurrences"("category_id");

-- CreateIndex
CREATE INDEX "account_recurrence_tags_recurrence_id_idx" ON "account_recurrence_tags"("recurrence_id");

-- CreateIndex
CREATE INDEX "account_recurrence_tags_tag_id_idx" ON "account_recurrence_tags"("tag_id");

-- CreateIndex
CREATE UNIQUE INDEX "payables_recurrence_id_recurrence_occurrence_index_key" ON "payables"("recurrence_id", "recurrence_occurrence_index");

-- CreateIndex
CREATE INDEX "payables_organization_id_recurrence_id_idx" ON "payables"("organization_id", "recurrence_id");

-- CreateIndex
CREATE UNIQUE INDEX "receivables_recurrence_id_recurrence_occurrence_index_key" ON "receivables"("recurrence_id", "recurrence_occurrence_index");

-- CreateIndex
CREATE INDEX "receivables_organization_id_recurrence_id_idx" ON "receivables"("organization_id", "recurrence_id");

-- AddForeignKey
ALTER TABLE "payables" ADD CONSTRAINT "payables_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "account_recurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "account_recurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrences" ADD CONSTRAINT "account_recurrences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrences" ADD CONSTRAINT "account_recurrences_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrences" ADD CONSTRAINT "account_recurrences_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrences" ADD CONSTRAINT "account_recurrences_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrence_tags" ADD CONSTRAINT "account_recurrence_tags_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "account_recurrences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrence_tags" ADD CONSTRAINT "account_recurrence_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;
