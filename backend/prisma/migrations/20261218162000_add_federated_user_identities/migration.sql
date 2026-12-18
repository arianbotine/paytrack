-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('GOOGLE');

-- CreateTable
CREATE TABLE "user_identities" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "provider_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_identities_provider_provider_account_id_key" ON "user_identities"("provider", "provider_account_id");

-- CreateIndex
CREATE INDEX "user_identities_user_id_idx" ON "user_identities"("user_id");

-- AddForeignKey
ALTER TABLE "user_identities" ADD CONSTRAINT "user_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing Google links from better-auth tables before dropping them
INSERT INTO "user_identities" (
    "id",
    "user_id",
    "provider",
    "provider_account_id",
    "provider_email",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid()::text,
    u."id",
    'GOOGLE'::"AuthProvider",
    ba."account_id",
    LOWER(TRIM(bu."email")),
    COALESCE(ba."created_at", CURRENT_TIMESTAMP),
    COALESCE(ba."updated_at", CURRENT_TIMESTAMP)
FROM "ba_account" ba
INNER JOIN "ba_user" bu ON bu."id" = ba."user_id"
INNER JOIN "users" u ON LOWER(TRIM(u."email")) = LOWER(TRIM(bu."email"))
WHERE LOWER(ba."provider_id") = 'google'
  AND ba."account_id" IS NOT NULL
  AND ba."account_id" <> ''
ON CONFLICT ("provider", "provider_account_id") DO NOTHING;

-- Drop legacy better-auth tables
DROP TABLE IF EXISTS "ba_session";
DROP TABLE IF EXISTS "ba_account";
DROP TABLE IF EXISTS "ba_verification";
DROP TABLE IF EXISTS "ba_user";
