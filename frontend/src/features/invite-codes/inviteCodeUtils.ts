export type InviteCodeRole = 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER';
export type InviteCodeStatus = 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED';
export type InviteCodePurpose = 'JOIN_ORGANIZATION' | 'CREATE_ORGANIZATION';

export interface OrganizationCapacitySummary {
  maxUsers: number | null;
  activeUsersCount: number;
  activeCodesCount: number;
  usedSlots: number;
  remainingSlots: number | null;
  isAtLimit: boolean;
}

export interface InspectInviteCodeResponse {
  purpose: InviteCodePurpose;
  role: InviteCodeRole;
  organizationName: string | null;
}

export interface InviteCodeItem {
  id: string;
  code: string;
  purpose: InviteCodePurpose;
  role: InviteCodeRole;
  initialMaxUsers: number | null;
  status: InviteCodeStatus;
  expiresAt: string;
  createdAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  organization: {
    id: string;
    name: string;
    isActive: boolean;
  } | null;
  createdBy: {
    id: string;
    name: string;
    email: string;
  } | null;
  usedBy: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export const INVITE_CODE_LENGTH = 6;
export const MAX_EXPIRES_IN_MINUTES = 1440;

export const ROLE_OPTIONS: Array<{
  value: InviteCodeRole;
  label: string;
  description: string;
}> = [
  {
    value: 'VIEWER',
    label: 'Visualizador',
    description: 'Consulta lançamentos, parcelas e relatórios sem editar.',
  },
  {
    value: 'ACCOUNTANT',
    label: 'Contador',
    description: 'Gerencia contas, pagamentos, cadastros e relatórios.',
  },
  {
    value: 'ADMIN',
    label: 'Administrador',
    description: 'Gerencia operação financeira e usuários da organização.',
  },
  {
    value: 'OWNER',
    label: 'Proprietário',
    description: 'Acesso completo, configurações e códigos de acesso.',
  },
];

export const EXPIRATION_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: '30 min', minutes: 30 },
  { label: '2 horas', minutes: 120 },
  { label: '8 horas', minutes: 480 },
  { label: '24 horas', minutes: 1440 },
];

export const STATUS_META: Record<
  InviteCodeStatus,
  { label: string; color: 'success' | 'info' | 'default' | 'error' }
> = {
  ACTIVE: { label: 'Ativo', color: 'success' },
  USED: { label: 'Utilizado', color: 'info' },
  EXPIRED: { label: 'Expirado', color: 'default' },
  REVOKED: { label: 'Revogado', color: 'error' },
};

export function getRoleLabel(role: string): string {
  const found = ROLE_OPTIONS.find(option => option.value === role);
  return found ? found.label : role;
}

export function getPurposeLabel(purpose: InviteCodePurpose): string {
  return purpose === 'CREATE_ORGANIZATION'
    ? 'Criar organização'
    : 'Ingressar em organização';
}

export function getRoleChipColor(
  role: string
): 'primary' | 'secondary' | 'info' | 'default' {
  switch (role) {
    case 'OWNER':
      return 'primary';
    case 'ADMIN':
      return 'secondary';
    case 'ACCOUNTANT':
      return 'info';
    default:
      return 'default';
  }
}

export function sanitizeInviteCodeInput(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, INVITE_CODE_LENGTH);
}

export function formatInviteCode(raw: string): string {
  const clean = sanitizeInviteCodeInput(raw);
  if (clean.length <= 3) {
    return clean;
  }
  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
}

export function formatExpirationLocal(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '-';
  }
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function formatRelativeExpiration(
  isoDate: string,
  now: Date = new Date()
): string {
  const target = new Date(isoDate);
  const diffMs = target.getTime() - now.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return 'Expirado';
  }

  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `Expira em ${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) {
    return `Expira em ${hours}h`;
  }
  return `Expira em ${hours}h ${minutes}min`;
}

export function buildInviteShareText(params: {
  code: string;
  purpose?: InviteCodePurpose;
  organizationName?: string | null;
  role: string;
  expiresAt: string;
  appOrigin?: string;
}): string {
  const origin =
    params.appOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const formattedCode = formatInviteCode(params.code);
  const expiresLocal = formatExpirationLocal(params.expiresAt);
  const roleLabel = getRoleLabel(params.role);

  if (params.purpose === 'CREATE_ORGANIZATION') {
    return [
      'Você recebeu um código para criar sua nova organização no PayTrack como Proprietário.',
      `Código de acesso: ${formattedCode}`,
      `Válido até: ${expiresLocal}`,
      origin ? `Crie sua conta ou acesse em: ${origin}/register` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const orgName = params.organizationName || 'sua organização';
  return [
    `Você foi convidado para acessar ${orgName} no PayTrack como ${roleLabel}.`,
    `Código de acesso: ${formattedCode}`,
    `Válido até: ${expiresLocal}`,
    origin ? `Crie sua conta ou acesse em: ${origin}/register` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
