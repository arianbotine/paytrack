export type AppointmentStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface AppointmentCustomerSummary {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  document?: string | null;
}

export interface AppointmentReceivableSummary {
  id: string;
  amount: number;
  receivedAmount: number;
  status: 'PENDING' | 'PARTIAL' | 'PAID';
  totalInstallments: number;
}

export interface Appointment {
  id: string;
  organizationId: string;
  customerId: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  notes?: string | null;
  isOverbook: boolean;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
  customer: AppointmentCustomerSummary;
  receivable?: AppointmentReceivableSummary | null;
}

export interface AvailabilityRule {
  id?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface AvailabilityRulesResponse {
  rules: AvailabilityRule[];
  defaultDurationMinutes: number;
  timeZone: string;
}

export interface SchedulingBlock {
  id: string;
  organizationId: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  reason?: string | null;
  createdAt: string;
}

export interface AvailableSlot {
  startsAt: string;
  endsAt: string;
}

export interface AvailabilitySlotsResponse {
  date: string;
  timeZone: string;
  durationMinutes: number;
  slots: AvailableSlot[];
}

export interface NextAvailableSlot {
  date: string;
  startsAt: string;
  endsAt: string;
}

export interface NextAvailabilitySlotsResponse {
  timeZone: string;
  durationMinutes: number;
  horizonDays: number;
  searchedFrom: string;
  slots: NextAvailableSlot[];
}

export interface NextAvailableSlotsParams {
  durationMinutes?: number;
  limit?: number;
  from?: string;
  horizonDays?: number;
  excludeAppointmentId?: string;
}

export interface CreateAppointmentPayload {
  customerId: string;
  startsAt: string;
  endsAt: string;
  notes?: string;
  allowOutsideAvailability?: boolean;
}

export interface UpdateAppointmentPayload {
  customerId?: string;
  startsAt?: string;
  endsAt?: string;
  notes?: string | null;
  allowOutsideAvailability?: boolean;
}

export interface UpdateAppointmentStatusPayload {
  status: AppointmentStatus;
  cancelReason?: string;
}

export interface CreateSchedulingBlockPayload {
  startsAt: string;
  endsAt: string;
  allDay?: boolean;
  reason?: string;
}

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: 'Agendado',
  CONFIRMED: 'Confirmado',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
  NO_SHOW: 'Faltou',
};

export const APPOINTMENT_STATUS_COLORS: Record<
  AppointmentStatus,
  'primary' | 'info' | 'success' | 'default' | 'warning' | 'error'
> = {
  SCHEDULED: 'info',
  CONFIRMED: 'primary',
  COMPLETED: 'success',
  CANCELLED: 'default',
  NO_SHOW: 'warning',
};

export const APPOINTMENT_STATUS_ACCENT_COLOR: Record<AppointmentStatus, string> = {
  SCHEDULED: 'info.main',
  CONFIRMED: 'primary.main',
  COMPLETED: 'success.main',
  CANCELLED: 'text.disabled',
  NO_SHOW: 'warning.main',
};

export function isActiveAppointmentStatus(status: AppointmentStatus): boolean {
  return (
    status === 'SCHEDULED' ||
    status === 'CONFIRMED' ||
    status === 'COMPLETED'
  );
}

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  0: 'Domingo',
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
  6: 'Sábado',
};

export const DAY_OF_WEEK_SHORT: Record<number, string> = {
  0: 'Dom',
  1: 'Seg',
  2: 'Ter',
  3: 'Qua',
  4: 'Qui',
  5: 'Sex',
  6: 'Sáb',
};

export function getFinancialBadge(receivable?: AppointmentReceivableSummary | null): {
  label: string;
  color: 'success' | 'warning' | 'info' | 'default';
} {
  if (!receivable) {
    return { label: 'Sem cobrança', color: 'warning' };
  }
  if (receivable.status === 'PAID') {
    return { label: 'Pago', color: 'success' };
  }
  if (receivable.status === 'PARTIAL') {
    return { label: 'Parcial', color: 'info' };
  }
  return { label: 'A receber', color: 'info' };
}
