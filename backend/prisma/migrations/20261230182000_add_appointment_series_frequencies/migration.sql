CREATE TYPE "AppointmentSeriesFrequency" AS ENUM ('WEEKLY', 'BIWEEKLY', 'MONTHLY');

CREATE TYPE "AppointmentSeriesMonthlyMode" AS ENUM ('DAY_OF_MONTH', 'NTH_WEEKDAY_OF_MONTH');

ALTER TABLE "appointment_series"
  ADD COLUMN "frequency" "AppointmentSeriesFrequency" NOT NULL DEFAULT 'WEEKLY',
  ADD COLUMN "monthly_mode" "AppointmentSeriesMonthlyMode";
