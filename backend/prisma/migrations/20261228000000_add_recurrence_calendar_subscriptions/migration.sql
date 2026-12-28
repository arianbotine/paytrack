-- CreateTable
CREATE TABLE "recurrence_calendar_subscriptions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "recurrence_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reminder_hour" VARCHAR(5) NOT NULL DEFAULT '09:00',
    "offsets_minutes" INTEGER[] DEFAULT ARRAY[1440]::INTEGER[],
    "method" "CalendarReminderMethod" NOT NULL DEFAULT 'POPUP',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recurrence_calendar_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recurrence_calendar_subscriptions_organization_id_user_id_idx" ON "recurrence_calendar_subscriptions"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "recurrence_calendar_subscriptions_recurrence_id_idx" ON "recurrence_calendar_subscriptions"("recurrence_id");

-- CreateIndex
CREATE UNIQUE INDEX "recurrence_calendar_subscriptions_recurrence_id_user_id_key" ON "recurrence_calendar_subscriptions"("recurrence_id", "user_id");

-- AddForeignKey
ALTER TABLE "recurrence_calendar_subscriptions" ADD CONSTRAINT "recurrence_calendar_subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurrence_calendar_subscriptions" ADD CONSTRAINT "recurrence_calendar_subscriptions_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "account_recurrences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurrence_calendar_subscriptions" ADD CONSTRAINT "recurrence_calendar_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
