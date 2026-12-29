-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "scheduling_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "scheduling_default_duration_minutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "scheduling_time_zone" VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo';

-- AlterTable
ALTER TABLE "receivables" ADD COLUMN "appointment_id" TEXT;

-- CreateTable
CREATE TABLE "scheduling_availability_rules" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "end_time" VARCHAR(5) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduling_availability_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduling_blocks" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "all_day" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scheduling_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "notes" TEXT,
    "is_overbook" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "receivables_appointment_id_key" ON "receivables"("appointment_id");

-- CreateIndex
CREATE INDEX "receivables_organization_id_appointment_id_idx" ON "receivables"("organization_id", "appointment_id");

-- CreateIndex
CREATE INDEX "scheduling_availability_rules_organization_id_day_of_week_idx" ON "scheduling_availability_rules"("organization_id", "day_of_week");

-- CreateIndex
CREATE INDEX "scheduling_blocks_organization_id_starts_at_ends_at_idx" ON "scheduling_blocks"("organization_id", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "appointments_organization_id_starts_at_ends_at_idx" ON "appointments"("organization_id", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "appointments_organization_id_status_starts_at_idx" ON "appointments"("organization_id", "status", "starts_at");

-- CreateIndex
CREATE INDEX "appointments_customer_id_idx" ON "appointments"("customer_id");

-- AddForeignKey
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduling_availability_rules" ADD CONSTRAINT "scheduling_availability_rules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduling_blocks" ADD CONSTRAINT "scheduling_blocks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
