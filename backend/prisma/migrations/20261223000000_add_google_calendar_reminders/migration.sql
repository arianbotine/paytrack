-- CreateEnum
CREATE TYPE "GoogleCalendarConnectionStatus" AS ENUM ('ACTIVE', 'REAUTH_REQUIRED');

-- CreateEnum
CREATE TYPE "CalendarReminderMethod" AS ENUM ('POPUP', 'EMAIL', 'BOTH');

-- CreateEnum
CREATE TYPE "CalendarSyncStatus" AS ENUM ('PENDING', 'SYNCED', 'FAILED', 'REAUTH_REQUIRED');

-- CreateEnum
CREATE TYPE "CalendarAccountType" AS ENUM ('PAYABLE', 'RECEIVABLE');

-- CreateTable
CREATE TABLE "user_google_calendar_connections" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "google_email" TEXT,
    "encrypted_access_token" TEXT NOT NULL,
    "encrypted_refresh_token" TEXT NOT NULL,
    "token_expires_at" TIMESTAMP(3),
    "calendar_id" TEXT NOT NULL,
    "time_zone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "default_reminder_hour" VARCHAR(5) NOT NULL DEFAULT '09:00',
    "default_offsets_minutes" INTEGER[] DEFAULT ARRAY[1440]::INTEGER[],
    "default_method" "CalendarReminderMethod" NOT NULL DEFAULT 'POPUP',
    "auto_enable_on_create" BOOLEAN NOT NULL DEFAULT false,
    "status" "GoogleCalendarConnectionStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_google_calendar_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_reminder_events" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_type" "CalendarAccountType" NOT NULL,
    "payable_installment_id" TEXT,
    "receivable_installment_id" TEXT,
    "google_event_id" TEXT,
    "reminder_hour" VARCHAR(5) NOT NULL DEFAULT '09:00',
    "offsets_minutes" INTEGER[],
    "method" "CalendarReminderMethod" NOT NULL DEFAULT 'POPUP',
    "sync_status" "CalendarSyncStatus" NOT NULL DEFAULT 'PENDING',
    "last_error" TEXT,
    "last_synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_reminder_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_google_calendar_connections_user_id_key" ON "user_google_calendar_connections"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_reminder_events_user_id_payable_installment_id_key" ON "calendar_reminder_events"("user_id", "payable_installment_id");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_reminder_events_user_id_receivable_installment_id_key" ON "calendar_reminder_events"("user_id", "receivable_installment_id");

-- CreateIndex
CREATE INDEX "calendar_reminder_events_organization_id_user_id_sync_statu_idx" ON "calendar_reminder_events"("organization_id", "user_id", "sync_status");

-- CreateIndex
CREATE INDEX "calendar_reminder_events_payable_installment_id_idx" ON "calendar_reminder_events"("payable_installment_id");

-- CreateIndex
CREATE INDEX "calendar_reminder_events_receivable_installment_id_idx" ON "calendar_reminder_events"("receivable_installment_id");

-- AddForeignKey
ALTER TABLE "user_google_calendar_connections" ADD CONSTRAINT "user_google_calendar_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_reminder_events" ADD CONSTRAINT "calendar_reminder_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_reminder_events" ADD CONSTRAINT "calendar_reminder_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_reminder_events" ADD CONSTRAINT "calendar_reminder_events_payable_installment_id_fkey" FOREIGN KEY ("payable_installment_id") REFERENCES "payable_installments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_reminder_events" ADD CONSTRAINT "calendar_reminder_events_receivable_installment_id_fkey" FOREIGN KEY ("receivable_installment_id") REFERENCES "receivable_installments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
