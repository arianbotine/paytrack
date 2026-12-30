CREATE TABLE "appointment_series_customers" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "series_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_series_customers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "appointment_participants" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "appointment_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_participants_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "receivables" ADD COLUMN "appointment_participant_id" TEXT;

INSERT INTO "appointment_series_customers" ("id", "organization_id", "series_id", "customer_id", "created_at")
SELECT gen_random_uuid()::text, "organization_id", "id", "customer_id", "created_at"
FROM "appointment_series";

INSERT INTO "appointment_participants" ("id", "organization_id", "appointment_id", "customer_id", "status", "cancelled_at", "cancel_reason", "created_at", "updated_at")
SELECT gen_random_uuid()::text, "organization_id", "id", "customer_id", "status", "cancelled_at", "cancel_reason", "created_at", "updated_at"
FROM "appointments";

UPDATE "receivables" r
SET "appointment_participant_id" = ap."id"
FROM "appointment_participants" ap
WHERE r."appointment_id" IS NOT NULL
  AND ap."appointment_id" = r."appointment_id"
  AND ap."customer_id" = r."customer_id";

DROP INDEX IF EXISTS "receivables_appointment_id_key";

CREATE UNIQUE INDEX "appointment_series_customers_series_id_customer_id_key" ON "appointment_series_customers"("series_id", "customer_id");
CREATE INDEX "appointment_series_customers_organization_id_series_id_idx" ON "appointment_series_customers"("organization_id", "series_id");
CREATE INDEX "appointment_series_customers_organization_id_customer_id_idx" ON "appointment_series_customers"("organization_id", "customer_id");

CREATE UNIQUE INDEX "appointment_participants_appointment_id_customer_id_key" ON "appointment_participants"("appointment_id", "customer_id");
CREATE INDEX "appointment_participants_organization_id_appointment_id_idx" ON "appointment_participants"("organization_id", "appointment_id");
CREATE INDEX "appointment_participants_organization_id_customer_id_idx" ON "appointment_participants"("organization_id", "customer_id");

CREATE UNIQUE INDEX "receivables_appointment_participant_id_key" ON "receivables"("appointment_participant_id");
CREATE INDEX "receivables_organization_id_appointment_participant_id_idx" ON "receivables"("organization_id", "appointment_participant_id");

ALTER TABLE "appointment_series_customers" ADD CONSTRAINT "appointment_series_customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_series_customers" ADD CONSTRAINT "appointment_series_customers_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "appointment_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_series_customers" ADD CONSTRAINT "appointment_series_customers_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "appointment_participants" ADD CONSTRAINT "appointment_participants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_participants" ADD CONSTRAINT "appointment_participants_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "appointment_participants" ADD CONSTRAINT "appointment_participants_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "receivables" ADD CONSTRAINT "receivables_appointment_participant_id_fkey" FOREIGN KEY ("appointment_participant_id") REFERENCES "appointment_participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
