-- CreateEnum
CREATE TYPE "InviteCodePurpose" AS ENUM ('JOIN_ORGANIZATION', 'CREATE_ORGANIZATION');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "max_users" INTEGER;

-- AlterTable
ALTER TABLE "organization_invite_codes"
    ADD COLUMN "purpose" "InviteCodePurpose" NOT NULL DEFAULT 'JOIN_ORGANIZATION',
    ADD COLUMN "initial_max_users" INTEGER,
    ALTER COLUMN "organization_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "organization_invite_codes_organization_id_purpose_used_at_r_idx" ON "organization_invite_codes"("organization_id", "purpose", "used_at", "revoked_at", "expires_at");
