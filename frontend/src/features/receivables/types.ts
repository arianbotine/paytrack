import { z } from 'zod';
import { getTodayLocalInput } from '../../shared/utils/dateUtils';
import { createPaymentOnAccountSchema } from '../../shared/schemas/accountSchemas';
import type {
  CalendarReminderInput,
  CalendarReminderSummary,
} from '../integrations/services/integrationsService';
import type {
  AccountRecurrenceSummary,
  RecurrenceInput,
} from '../../shared/utils/recurrenceUtils';

// ============================================================
// Types & Interfaces
// ============================================================

export interface Customer {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
  color?: string;
  type?: 'PAYABLE' | 'RECEIVABLE';
}

export interface Tag {
  id: string;
  name: string;
  color?: string;
}

export type ReceivableStatus = 'PENDING' | 'PAID' | 'PARTIAL';

export interface ReceivableInstallment {
  id: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  receivedAmount: number;
  dueDate: string;
  status: ReceivableStatus;
  notes?: string;
  calendarReminder?: CalendarReminderSummary;
  tags?: { tag: Tag }[];
  isOverdue?: boolean;
  receivable?: {
    id: string;
    customer: { id: string; name: string };
  };
}

export interface ReceivableAppointmentSummary {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
}

export interface ReceivableAppointmentSeriesSummary {
  id: string;
  weekdays: number[];
  startTime: string;
  durationMinutes: number;
  startDate: string;
  endDate?: string | null;
  plannedOccurrences: number;
  billingMode: string;
}

export interface Receivable {
  id: string;
  amount: number;
  nextUnpaidDueDate: string | null;
  nextUnpaidAmount: number | null;
  status: ReceivableStatus;
  receivedAmount: number;
  notes?: string;
  totalInstallments: number;
  customer: Customer;
  category?: Category;
  tags: { tag: Tag }[];
  installments: ReceivableInstallment[];
  recurrence?: AccountRecurrenceSummary | null;
  recurrenceOccurrenceIndex?: number | null;
  appointmentId?: string | null;
  appointment?: ReceivableAppointmentSummary | null;
  appointmentSeriesId?: string | null;
  appointmentSeries?: ReceivableAppointmentSeriesSummary | null;
  createdAt: string;
}

export interface ReceivablesResponse {
  data: Receivable[];
  total: number;
}

// ============================================================
// Validation Schema
// ============================================================

const paymentOnAccountSchema = createPaymentOnAccountSchema('recebimento');

export const receivableSchema = z.object({
  amount: z.coerce.number().positive('Valor deve ser positivo'),
  firstDueDate: z.string().min(1, 'Data de vencimento é obrigatória'),
  customerId: z.string().min(1, 'Cliente é obrigatório'),
  categoryId: z.string().optional(),
  tagIds: z.array(z.string()).optional(),
  notes: z.string().optional(),
  // Campos de parcelas
  installmentCount: z.coerce.number().int().min(1).max(120).optional(),
  dueDates: z.array(z.string()).optional(),
  // Campo de pagamento opcional
  payment: paymentOnAccountSchema.optional(),
});

export type ReceivableFormData = z.infer<typeof receivableSchema> & {
  appointmentId?: string;
  appointmentParticipantId?: string;
  appointmentSeriesId?: string;
  calendarReminder?: CalendarReminderInput;
  recurrence?: RecurrenceInput;
};

// ============================================================
// Status Options for Filters
// ============================================================

export const statusOptions = [
  { value: 'ALL', label: 'Todos' },
  { value: 'PENDING', label: 'Pendente' },
  { value: 'PARTIAL', label: 'Parcial' },
  { value: 'PAID', label: 'Recebido' },
] as const;

// ============================================================
// Utility Functions
// ============================================================

export const getDefaultFormValues = (): ReceivableFormData => ({
  amount: 0,
  firstDueDate: getTodayLocalInput(),
  customerId: '',
  categoryId: '',
  tagIds: [],
  notes: '',
  installmentCount: 1,
});
