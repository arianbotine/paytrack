-- CreateTable
CREATE TABLE "organization_invite_codes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "code" VARCHAR(6) NOT NULL,
    "role" "UserRole" NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_by_id" TEXT,
    "used_at" TIMESTAMP(3),
    "used_by_id" TEXT,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_invite_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_invite_codes_code_key" ON "organization_invite_codes"("code");

-- CreateIndex
CREATE INDEX "organization_invite_codes_organization_id_created_at_idx" ON "organization_invite_codes"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "organization_invite_codes_organization_id_expires_at_idx" ON "organization_invite_codes"("organization_id", "expires_at");

-- AddForeignKey
ALTER TABLE "organization_invite_codes" ADD CONSTRAINT "organization_invite_codes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_invite_codes" ADD CONSTRAINT "organization_invite_codes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_invite_codes" ADD CONSTRAINT "organization_invite_codes_used_by_id_fkey" FOREIGN KEY ("used_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
