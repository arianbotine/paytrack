-- CreateEnum
CREATE TYPE "SupportTicketType" AS ENUM ('BUG', 'IMPROVEMENT', 'FEEDBACK');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'WAITING_USER_REPLY', 'WAITING_ADMIN_FINAL', 'CLOSED');

-- CreateEnum
CREATE TYPE "SupportTicketDecision" AS ENUM ('ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SupportTicketDecisionReason" AS ENUM ('BUG_CONFIRMED', 'IMPROVEMENT_PLANNED', 'FEEDBACK_RECORDED', 'ALREADY_AVAILABLE', 'EXPECTED_BEHAVIOR', 'OUT_OF_SCOPE', 'DUPLICATE', 'INSUFFICIENT_INFO', 'NOT_FEASIBLE_NOW');

-- CreateEnum
CREATE TYPE "SupportTicketStage" AS ENUM ('OPENING', 'ADMIN_RESPONSE', 'USER_REPLY', 'ADMIN_FINAL_RESPONSE');

-- CreateEnum
CREATE TYPE "SupportTicketAuthorRole" AS ENUM ('USER', 'ADMIN');

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "protocol_number" SERIAL NOT NULL,
    "type" "SupportTicketType" NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "subject" VARCHAR(160) NOT NULL,
    "related_menus" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "decision" "SupportTicketDecision",
    "decision_reason" "SupportTicketDecisionReason",
    "created_by_user_id" TEXT,
    "organization_id" TEXT,
    "responded_by_admin_id" TEXT,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_entries" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "stage" "SupportTicketStage" NOT NULL,
    "author_role" "SupportTicketAuthorRole" NOT NULL,
    "author_user_id" TEXT,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_protocol_number_key" ON "support_tickets"("protocol_number");

-- CreateIndex
CREATE INDEX "support_tickets_created_by_user_id_status_updated_at_idx" ON "support_tickets"("created_by_user_id", "status", "updated_at");

-- CreateIndex
CREATE INDEX "support_tickets_status_updated_at_idx" ON "support_tickets"("status", "updated_at");

-- CreateIndex
CREATE INDEX "support_tickets_organization_id_idx" ON "support_tickets"("organization_id");

-- CreateIndex
CREATE INDEX "support_tickets_type_idx" ON "support_tickets"("type");

-- CreateIndex
CREATE INDEX "support_tickets_decision_idx" ON "support_tickets"("decision");

-- CreateIndex
CREATE UNIQUE INDEX "support_ticket_entries_ticket_id_stage_key" ON "support_ticket_entries"("ticket_id", "stage");

-- CreateIndex
CREATE INDEX "support_ticket_entries_ticket_id_created_at_idx" ON "support_ticket_entries"("ticket_id", "created_at");

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_responded_by_admin_id_fkey" FOREIGN KEY ("responded_by_admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_entries" ADD CONSTRAINT "support_ticket_entries_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_entries" ADD CONSTRAINT "support_ticket_entries_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
