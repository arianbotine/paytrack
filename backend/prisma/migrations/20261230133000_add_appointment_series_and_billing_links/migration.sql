-- CreateEnum
CREATE TYPE "AppointmentSeriesBillingMode" AS ENUM ('NONE', 'PER_APPOINTMENT', 'PERIODIC_RECURRENCE', 'SINGLE_PACKAGE');

-- CreateEnum
CREATE TYPE "AppointmentSeriesEndType" AS ENUM ('OCCURRENCE_COUNT', 'UNTIL_DATE');

-- CreateTable
CREATE TABLE "appointment_series" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "weekdays" INTEGER[],
    "start_time" VARCHAR(5) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo',
    "start_date" DATE NOT NULL,
    "end_type" "AppointmentSeriesEndType" NOT NULL,
    "end_date" DATE,
    "planned_occurrences" INTEGER NOT NULL,
    "notes" TEXT,
    "billing_mode" "AppointmentSeriesBillingMode" NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointment_series_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN "series_id" TEXT,
ADD COLUMN "series_occurrence_index" INTEGER;

-- AlterTable
ALTER TABLE "receivables" ADD COLUMN "appointment_series_id" TEXT;

-- AlterTable
ALTER TABLE "account_recurrences" ADD COLUMN "appointment_series_id" TEXT;

-- CreateIndex
CREATE INDEX "appointment_series_organization_id_customer_id_idx" ON "appointment_series"("organization_id", "customer_id");

-- CreateIndex
CREATE INDEX "appointment_series_organization_id_created_at_idx" ON "appointment_series"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_series_id_series_occurrence_index_key" ON "appointments"("series_id", "series_occurrence_index");

-- CreateIndex
CREATE INDEX "appointments_organization_id_series_id_starts_at_idx" ON "appointments"("organization_id", "series_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "receivables_appointment_series_id_key" ON "receivables"("appointment_series_id");

-- CreateIndex
CREATE INDEX "receivables_organization_id_appointment_series_id_idx" ON "receivables"("organization_id", "appointment_series_id");

-- CreateIndex
CREATE UNIQUE INDEX "account_recurrences_appointment_series_id_key" ON "account_recurrences"("appointment_series_id");

-- CreateIndex
CREATE INDEX "account_recurrences_organization_id_appointment_series_id_idx" ON "account_recurrences"("organization_id", "appointment_series_id");

-- AddForeignKey
ALTER TABLE "appointment_series" ADD CONSTRAINT "appointment_series_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_series" ADD CONSTRAINT "appointment_series_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "appointment_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_appointment_series_id_fkey" FOREIGN KEY ("appointment_series_id") REFERENCES "appointment_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_recurrences" ADD CONSTRAINT "account_recurrences_appointment_series_id_fkey" FOREIGN KEY ("appointment_series_id") REFERENCES "appointment_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;
