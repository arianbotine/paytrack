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

export interface AppointmentParticipant {
  id: string;
  appointmentId: string;
  customerId: string;
  status: AppointmentStatus;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  customer: AppointmentCustomerSummary;
  receivable?: AppointmentReceivableSummary | null;
}

export type AppointmentMutationScope = 'SINGLE' | 'THIS_AND_FOLLOWING';

export type AppointmentSeriesBillingMode =
  | 'NONE'
  | 'PER_APPOINTMENT'
  | 'PERIODIC_RECURRENCE'
  | 'SINGLE_PACKAGE';

export type AppointmentSeriesEndType = 'OCCURRENCE_COUNT' | 'UNTIL_DATE';

export type AppointmentSeriesFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';

export type AppointmentSeriesMonthlyMode =
  | 'DAY_OF_MONTH'
  | 'NTH_WEEKDAY_OF_MONTH';

export type SeriesOccurrencePreviewStatus =
  | 'AVAILABLE'
  | 'CONFLICT'
  | 'OUTSIDE_AVAILABILITY';

export interface AppointmentSeriesRecurrenceSummary {
  id: string;
  amount: number;
  frequency:
    | 'WEEKLY'
    | 'BIWEEKLY'
    | 'MONTHLY'
    | 'BIMONTHLY'
    | 'QUARTERLY'
    | 'SEMIANNUAL'
    | 'ANNUAL';
  status: 'ACTIVE' | 'CANCELLED';
  startDueDate: string;
  nextOccurrenceDate?: string | null;
}

export interface AppointmentSeriesSummary {
  id: string;
  frequency?: AppointmentSeriesFrequency;
  monthlyMode?: AppointmentSeriesMonthlyMode | null;
  weekdays: number[];
  startTime: string;
  durationMinutes: number;
  timezone: string;
  startDate: string;
  endType: AppointmentSeriesEndType;
  endDate?: string | null;
  plannedOccurrences: number;
  notes?: string | null;
  billingMode: AppointmentSeriesBillingMode;
  receivable?: AppointmentReceivableSummary | null;
  accountRecurrence?: AppointmentSeriesRecurrenceSummary | null;
}

export interface Appointment {
  id: string;
  organizationId: string;
  customerId: string;
  seriesId?: string | null;
  seriesOccurrenceIndex?: number | null;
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
  participants?: AppointmentParticipant[];
  receivable?: AppointmentReceivableSummary | null;
  series?: AppointmentSeriesSummary | null;
  affectedCount?: number;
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
  customerId?: string;
  customerIds?: string[];
  startsAt: string;
  endsAt: string;
  notes?: string;
  allowOutsideAvailability?: boolean;
}

export interface UpdateAppointmentPayload {
  customerId?: string;
  customerIds?: string[];
  startsAt?: string;
  endsAt?: string;
  notes?: string | null;
  allowOutsideAvailability?: boolean;
  scope?: AppointmentMutationScope;
}

export interface UpdateAppointmentStatusPayload {
  status: AppointmentStatus;
  cancelReason?: string;
  scope?: AppointmentMutationScope;
}

export interface UpdateAppointmentParticipantStatusPayload {
  status: AppointmentStatus;
  cancelReason?: string;
}

export interface SeriesBillingInput {
  mode: AppointmentSeriesBillingMode;
  amount?: number;
  categoryId?: string;
  tagIds?: string[];
  notes?: string;
  installmentCount?: number;
  dueDates?: string[];
  firstDueDate?: string;
  recurrence?: {
    frequency: AppointmentSeriesRecurrenceSummary['frequency'];
    endType: 'INDEFINITE' | 'END_OF_YEAR' | 'UNTIL_MONTH' | 'OCCURRENCE_COUNT';
    endMonth?: number;
    endYear?: number;
    maxOccurrences?: number;
  };
}

export interface PreviewAppointmentSeriesPayload {
  customerId?: string;
  customerIds?: string[];
  frequency?: AppointmentSeriesFrequency;
  monthlyMode?: AppointmentSeriesMonthlyMode;
  weekdays?: number[];
  startTime: string;
  durationMinutes: number;
  startDate: string;
  endType: AppointmentSeriesEndType;
  occurrenceCount?: number;
  endDate?: string;
  compensateSkippedConflicts?: boolean;
}

export interface CreateAppointmentSeriesPayload
  extends PreviewAppointmentSeriesPayload {
  notes?: string;
  skipConflicts?: boolean;
  overbookDates?: string[];
  skippedDates?: string[];
  billing?: SeriesBillingInput;
}

export interface PreviewExtendAppointmentSeriesPayload {
  endType: AppointmentSeriesEndType;
  occurrenceCount?: number;
  endDate?: string;
  compensateSkippedConflicts?: boolean;
}

export interface ExtendAppointmentSeriesPayload
  extends PreviewExtendAppointmentSeriesPayload {
  skipConflicts?: boolean;
  overbookDates?: string[];
  skippedDates?: string[];
}

export interface SeriesOccurrencePreviewItem {
  date: string;
  startsAt: string;
  endsAt: string;
  status: SeriesOccurrencePreviewStatus;
  conflictCustomerName?: string | null;
  blockedReason?: string | null;
  outsideAvailabilityReason?: string | null;
  isCompensated: boolean;
}

export interface SeriesPreviewResponse {
  seriesId?: string;
  nextStartDate?: string;
  timeZone: string;
  occurrences: SeriesOccurrencePreviewItem[];
  summary: {
    totalCandidates: number;
    availableCount: number;
    conflictCount: number;
    outsideAvailabilityCount: number;
    compensatedCount: number;
  };
}

export interface SeriesMutationResponse {
  series: AppointmentSeriesSummary;
  createdCount: number;
  appointments: Appointment[];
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

export const SERIES_FREQUENCY_LABELS: Record<
  AppointmentSeriesFrequency,
  string
> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quinzenal',
  MONTHLY: 'Mensal',
};

const ORDINAL_FEMININE: Record<number, string> = {
  1: '1ª',
  2: '2ª',
  3: '3ª',
  4: '4ª',
};

const ORDINAL_MASCULINE: Record<number, string> = {
  1: '1º',
  2: '2º',
  3: '3º',
  4: '4º',
};

export function describeMonthlyDateRule(dateStr: string): {
  dayOfMonthLabel: string;
  nthWeekdayLabel: string;
} {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return {
      dayOfMonthLabel: 'No mesmo dia do mês',
      nthWeekdayLabel: 'No mesmo dia da semana do mês',
    };
  }
  const [year, month, day] = parts;
  const dt = new Date(year, month - 1, day, 12, 0, 0);
  const weekday = dt.getDay();
  const nth = Math.ceil(day / 7);
  const isMasculine = weekday === 0 || weekday === 6;
  const dayName = DAY_OF_WEEK_LABELS[weekday].toLowerCase();
  const prefix = isMasculine ? 'Todo' : 'Toda';

  let nthLabel: string;
  if (nth >= 5) {
    nthLabel = isMasculine
      ? `Último ${dayName} do mês`
      : `Última ${dayName} do mês`;
  } else {
    const ord = isMasculine ? ORDINAL_MASCULINE[nth] : ORDINAL_FEMININE[nth];
    nthLabel = `${prefix} ${ord} ${dayName} do mês`;
  }

  return {
    dayOfMonthLabel: `Todo dia ${day} do mês`,
    nthWeekdayLabel: nthLabel,
  };
}

export function formatSeriesRuleSummary(series: {
  frequency?: AppointmentSeriesFrequency;
  monthlyMode?: AppointmentSeriesMonthlyMode | null;
  weekdays: number[];
  startDate: string;
  startTime: string;
  durationMinutes: number;
}): string {
  const freq = series.frequency ?? 'WEEKLY';
  const freqLabel = SERIES_FREQUENCY_LABELS[freq];
  const timePart = `${series.startTime} (${series.durationMinutes} min)`;

  if (freq === 'MONTHLY') {
    const dateKey = series.startDate.slice(0, 10);
    const { dayOfMonthLabel, nthWeekdayLabel } =
      describeMonthlyDateRule(dateKey);
    const ruleLabel =
      series.monthlyMode === 'NTH_WEEKDAY_OF_MONTH'
        ? nthWeekdayLabel.replace(' do mês', '')
        : dayOfMonthLabel.replace(' do mês', '');
    return `${freqLabel} • ${ruleLabel} • ${timePart}`;
  }

  const daysLabel = series.weekdays.map(d => DAY_OF_WEEK_SHORT[d]).join(', ');
  return `${freqLabel} • ${daysLabel} • ${timePart}`;
}

export const SERIES_RECURRENCE_FREQUENCY_LABELS: Record<
  AppointmentSeriesRecurrenceSummary['frequency'],
  string
> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quinzenal',
  MONTHLY: 'Mensal',
  BIMONTHLY: 'Bimestral',
  QUARTERLY: 'Trimestral',
  SEMIANNUAL: 'Semestral',
  ANNUAL: 'Anual',
};

export function getAppointmentParticipants(
  appointment: Pick<
    Appointment,
    'id' | 'customerId' | 'customer' | 'status' | 'receivable' | 'participants'
  >
): AppointmentParticipant[] {
  if (appointment.participants && appointment.participants.length > 0) {
    return appointment.participants;
  }
  return [
    {
      id: `primary-${appointment.id}`,
      appointmentId: appointment.id,
      customerId: appointment.customerId,
      status: appointment.status,
      customer: appointment.customer,
      receivable: appointment.receivable ?? null,
    },
  ];
}

export function formatAppointmentCustomerLabel(
  appointment: Pick<
    Appointment,
    'id' | 'customerId' | 'customer' | 'status' | 'receivable' | 'participants'
  >
): string {
  const participants = getAppointmentParticipants(appointment);
  if (participants.length <= 1) {
    return participants[0]?.customer.name ?? appointment.customer.name;
  }
  if (participants.length === 2) {
    return `${participants[0].customer.name}, ${participants[1].customer.name}`;
  }
  return `${participants[0].customer.name} +${participants.length - 1}`;
}

export function getAppointmentFinancialBadge(appointment: {
  participants?: AppointmentParticipant[];
  receivable?: AppointmentReceivableSummary | null;
  series?: AppointmentSeriesSummary | null;
}): {
  label: string;
  color: 'success' | 'warning' | 'info' | 'default';
  hasBilling: boolean;
} {
  if (appointment.participants && appointment.participants.length > 1) {
    const total = appointment.participants.length;
    const billed = appointment.participants.filter(p => Boolean(p.receivable));
    if (billed.length === 0) {
      return { label: 'Sem cobrança', color: 'warning', hasBilling: false };
    }
    const paidCount = billed.filter(p => p.receivable?.status === 'PAID').length;
    if (billed.length === total && paidCount === total) {
      return { label: 'Pago', color: 'success', hasBilling: true };
    }
    return {
      label: `${billed.length}/${total} cobrados`,
      color: 'info',
      hasBilling: true,
    };
  }
  if (appointment.receivable) {
    const base = getFinancialBadge(appointment.receivable);
    return { ...base, hasBilling: true };
  }
  if (appointment.series?.receivable) {
    const base = getFinancialBadge(appointment.series.receivable);
    return { ...base, hasBilling: true };
  }
  if (appointment.series?.accountRecurrence) {
    const freqLabel =
      SERIES_RECURRENCE_FREQUENCY_LABELS[
        appointment.series.accountRecurrence.frequency
      ] ?? 'Periódica';
    return {
      label: `Cobrança · ${freqLabel}`,
      color:
        appointment.series.accountRecurrence.status === 'CANCELLED'
          ? 'default'
          : 'info',
      hasBilling: true,
    };
  }
  return { label: 'Sem cobrança', color: 'warning', hasBilling: false };
}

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
