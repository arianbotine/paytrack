export type SupportTicketType = 'BUG' | 'IMPROVEMENT' | 'FEEDBACK';

export type SupportTicketStatus =
  | 'OPEN'
  | 'WAITING_USER_REPLY'
  | 'WAITING_ADMIN_FINAL'
  | 'CLOSED';

export type SupportTicketDecision = 'ACCEPTED' | 'REJECTED' | 'CANCELLED';

export type SupportTicketDecisionReason =
  | 'BUG_CONFIRMED'
  | 'IMPROVEMENT_PLANNED'
  | 'FEEDBACK_RECORDED'
  | 'ALREADY_AVAILABLE'
  | 'EXPECTED_BEHAVIOR'
  | 'OUT_OF_SCOPE'
  | 'DUPLICATE'
  | 'INSUFFICIENT_INFO'
  | 'NOT_FEASIBLE_NOW'
  | 'CANCELLED_BY_USER';

export type SupportTicketStage =
  | 'OPENING'
  | 'ADMIN_RESPONSE'
  | 'USER_REPLY'
  | 'ADMIN_FINAL_RESPONSE'
  | 'USER_CANCELLATION';

export type SupportTicketAuthorRole = 'USER' | 'ADMIN';

export type AdminFirstResponseAction =
  | 'REQUEST_CLARIFICATION'
  | 'ACCEPT'
  | 'REJECT';

export type AdminFinalDecisionAction = 'ACCEPT' | 'REJECT';

export type AdminTicketQueue =
  | 'PENDING_ADMIN'
  | 'WAITING_USER'
  | 'CLOSED'
  | 'ALL';

export interface TicketPerson {
  id: string;
  name: string;
  email: string;
}

export interface TicketOrganization {
  id: string;
  name: string;
}

export interface TicketEntry {
  id: string;
  stage: SupportTicketStage;
  authorRole: SupportTicketAuthorRole;
  author: TicketPerson | null;
  content: string;
  createdAt: string;
}

export interface TicketSummary {
  id: string;
  protocolNumber: number;
  protocolCode: string;
  type: SupportTicketType;
  status: SupportTicketStatus;
  subject: string;
  relatedMenus: string[];
  decision: SupportTicketDecision | null;
  decisionReason: SupportTicketDecisionReason | null;
  createdByUser: TicketPerson | null;
  organization: TicketOrganization | null;
  respondedByAdmin: TicketPerson | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketDetail extends TicketSummary {
  entries: TicketEntry[];
}

export interface PaginatedTickets {
  items: TicketSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UserTicketsSummary {
  total: number;
  openCount: number;
  waitingUserReplyCount: number;
  waitingAdminFinalCount: number;
  closedCount: number;
}

export interface AdminTicketsSummary {
  pendingAdminCount: number;
  openCount: number;
  waitingAdminFinalCount: number;
  waitingUserCount: number;
  closedCount: number;
}

export interface CreateTicketPayload {
  type: SupportTicketType;
  subject: string;
  description: string;
  relatedMenus?: string[];
}

export interface ReplyTicketPayload {
  content: string;
}

export interface CloseTicketPayload {
  content: string;
}

export interface AdminRespondPayload {
  action: AdminFirstResponseAction;
  content: string;
  decisionReason?: SupportTicketDecisionReason;
}

export interface AdminFinalResponsePayload {
  action: AdminFinalDecisionAction;
  content: string;
  decisionReason: SupportTicketDecisionReason;
}

export interface ListUserTicketsParams {
  status?: SupportTicketStatus;
  type?: SupportTicketType;
  page?: number;
  limit?: number;
}

export interface ListAdminTicketsParams {
  queue?: AdminTicketQueue;
  type?: SupportTicketType;
  decision?: SupportTicketDecision;
  organizationId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export const TICKET_TYPE_LABELS: Record<SupportTicketType, string> = {
  BUG: 'Bug',
  IMPROVEMENT: 'Melhoria',
  FEEDBACK: 'Feedback',
};

export const TICKET_TYPE_DESCRIPTIONS: Record<SupportTicketType, string> = {
  BUG: 'Algo não funcionou como esperado',
  IMPROVEMENT: 'Sugestão para evoluir o PayTrack',
  FEEDBACK: 'Opinião ou relato sobre sua experiência',
};

export const TICKET_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  OPEN: 'Aguardando resposta',
  WAITING_USER_REPLY: 'Aguardando sua réplica',
  WAITING_ADMIN_FINAL: 'Réplica enviada',
  CLOSED: 'Encerrado',
};

export const ADMIN_TICKET_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  OPEN: 'Aberto',
  WAITING_USER_REPLY: 'Aguardando usuário',
  WAITING_ADMIN_FINAL: 'Réplica recebida',
  CLOSED: 'Encerrado',
};

export const TICKET_DECISION_LABELS: Record<SupportTicketDecision, string> = {
  ACCEPTED: 'Acatado',
  REJECTED: 'Recusado',
  CANCELLED: 'Cancelado pelo autor',
};

export const TICKET_REASON_LABELS: Record<SupportTicketDecisionReason, string> =
  {
    BUG_CONFIRMED: 'Bug confirmado para correção',
    IMPROVEMENT_PLANNED: 'Melhoria incluída no roadmap',
    FEEDBACK_RECORDED: 'Feedback registrado pela equipe',
    ALREADY_AVAILABLE: 'Já disponível / orientação enviada',
    EXPECTED_BEHAVIOR: 'Comportamento esperado do sistema',
    OUT_OF_SCOPE: 'Fora do escopo do produto',
    DUPLICATE: 'Demanda duplicada',
    INSUFFICIENT_INFO: 'Informações insuficientes',
    NOT_FEASIBLE_NOW: 'Inviável neste momento',
    CANCELLED_BY_USER: 'Encerrado pelo autor',
  };

export const DECISION_REASONS_MAP: Record<
  SupportTicketDecision,
  SupportTicketDecisionReason[]
> = {
  ACCEPTED: [
    'BUG_CONFIRMED',
    'IMPROVEMENT_PLANNED',
    'FEEDBACK_RECORDED',
    'ALREADY_AVAILABLE',
  ],
  REJECTED: [
    'EXPECTED_BEHAVIOR',
    'OUT_OF_SCOPE',
    'DUPLICATE',
    'INSUFFICIENT_INFO',
    'NOT_FEASIBLE_NOW',
  ],
  CANCELLED: ['CANCELLED_BY_USER'],
};

export const TICKET_STAGE_LABELS: Record<SupportTicketStage, string> = {
  OPENING: 'Abertura',
  ADMIN_RESPONSE: 'Resposta da equipe',
  USER_REPLY: 'Réplica do usuário',
  ADMIN_FINAL_RESPONSE: 'Tréplica final',
  USER_CANCELLATION: 'Encerramento pelo autor',
};

export interface TicketMenuOption {
  key: string;
  label: string;
  group: 'Operação' | 'Cadastros' | 'Administração';
}

export const TICKET_MENU_OPTIONS: readonly TicketMenuOption[] = [
  { key: 'dashboard', label: 'Dashboard', group: 'Operação' },
  { key: 'payables', label: 'Contas a Pagar', group: 'Operação' },
  { key: 'receivables', label: 'Contas a Receber', group: 'Operação' },
  { key: 'payments', label: 'Pagamentos', group: 'Operação' },
  { key: 'reports', label: 'Relatórios', group: 'Operação' },
  { key: 'appointments', label: 'Agenda', group: 'Operação' },
  { key: 'batch-import', label: 'Cadastro em Lote', group: 'Operação' },
  { key: 'customers', label: 'Clientes', group: 'Cadastros' },
  { key: 'vendors', label: 'Fornecedores', group: 'Cadastros' },
  { key: 'categories', label: 'Categorias', group: 'Cadastros' },
  { key: 'tags', label: 'Tags', group: 'Cadastros' },
  { key: 'integrations', label: 'Google Calendar', group: 'Administração' },
  { key: 'users', label: 'Usuários', group: 'Administração' },
  {
    key: 'organization-settings',
    label: 'Configurações',
    group: 'Administração',
  },
];

const TICKET_MENU_LABEL_BY_KEY = new Map(
  TICKET_MENU_OPTIONS.map(option => [option.key, option.label])
);

export function getTicketMenuLabel(key: string): string {
  return TICKET_MENU_LABEL_BY_KEY.get(key) ?? key;
}

export function formatTicketDateTime(isoDate: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoDate));
}
