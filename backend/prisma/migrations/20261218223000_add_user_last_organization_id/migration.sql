-- AlterTable
ALTER TABLE "users" ADD COLUMN "last_organization_id" TEXT;

-- CreateIndex
CREATE INDEX "users_last_organization_id_idx" ON "users"("last_organization_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_last_organization_id_fkey" FOREIGN KEY ("last_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
