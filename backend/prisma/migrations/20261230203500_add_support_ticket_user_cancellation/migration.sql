-- AlterEnum
ALTER TYPE "SupportTicketDecision" ADD VALUE 'CANCELLED';

-- AlterEnum
ALTER TYPE "SupportTicketDecisionReason" ADD VALUE 'CANCELLED_BY_USER';

-- AlterEnum
ALTER TYPE "SupportTicketStage" ADD VALUE 'USER_CANCELLATION';
