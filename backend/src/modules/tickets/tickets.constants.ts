import {
  SupportTicketDecision,
  SupportTicketDecisionReason,
} from '../../infrastructure/database/prisma-client';

export enum AdminFirstResponseAction {
  REQUEST_CLARIFICATION = 'REQUEST_CLARIFICATION',
  ACCEPT = 'ACCEPT',
  REJECT = 'REJECT',
}

export enum AdminFinalDecisionAction {
  ACCEPT = 'ACCEPT',
  REJECT = 'REJECT',
}

export const DECISION_REASONS_BY_DECISION: Readonly<
  Record<SupportTicketDecision, readonly SupportTicketDecisionReason[]>
> = {
  [SupportTicketDecision.ACCEPTED]: [
    SupportTicketDecisionReason.BUG_CONFIRMED,
    SupportTicketDecisionReason.IMPROVEMENT_PLANNED,
    SupportTicketDecisionReason.FEEDBACK_RECORDED,
    SupportTicketDecisionReason.ALREADY_AVAILABLE,
  ],
  [SupportTicketDecision.REJECTED]: [
    SupportTicketDecisionReason.EXPECTED_BEHAVIOR,
    SupportTicketDecisionReason.OUT_OF_SCOPE,
    SupportTicketDecisionReason.DUPLICATE,
    SupportTicketDecisionReason.INSUFFICIENT_INFO,
    SupportTicketDecisionReason.NOT_FEASIBLE_NOW,
  ],
  [SupportTicketDecision.CANCELLED]: [
    SupportTicketDecisionReason.CANCELLED_BY_USER,
  ],
};

export function isDecisionReasonCompatible(
  decision: SupportTicketDecision,
  reason: SupportTicketDecisionReason
): boolean {
  return DECISION_REASONS_BY_DECISION[decision].includes(reason);
}

export function formatProtocolCode(protocolNumber: number): string {
  return `TK-${String(protocolNumber).padStart(4, '0')}`;
}
