import { z } from 'zod';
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

export interface Vendor {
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

export interface InstallmentItemTag {
  id: string;
  name: string;
  color?: string | null;
}

export interface PayableInstallmentItem {
  id: string;
  description: string;
  amount: number;
  sortOrder: number;
  splitIndex: number | null;
  splitTotal: number | null;
  createdAt: string;
  updatedAt: string;
  category?: { id: string; name: string; color?: string | null } | null;
  tags: InstallmentItemTag[];
}

export interface AffectedInstallmentCapacity {
  installmentNumber: number;
  installmentId: string;
  currentCapacity: number;
  splitAmount: number;
  adjustmentNeeded: number;
}

export interface PayableInstallmentItemsSummary {
  installmentAmount: number;
  itemsTotal: number;
  remainingAmountForItems: number;
}

export interface PayableInstallmentItemsResponse {
  data: PayableInstallmentItem[];
  summary: PayableInstallmentItemsSummary;
}

export type PayableStatus = 'PENDING' | 'PAID' | 'PARTIAL';

export interface PayableInstallment {
  id: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: PayableStatus;
  notes?: string;
  calendarReminder?: CalendarReminderSummary;
  tags?: Array<{
    tag: {
      id: string;
      name: string;
      color?: string;
    };
  }>;
  lineItems?: PayableInstallmentItem[];
  lineItemsCount?: number;
  itemsTotal?: number;
  remainingAmountForItems?: number;
  isOverdue?: boolean;
  payable?: {
    id: string;
    vendor: { id: string; name: string };
  };
}

export interface Payable {
  id: string;
  amount: number;
  nextUnpaidDueDate: string | null;
  nextUnpaidAmount: number | null;
  status: PayableStatus;
  paidAmount: number;
  notes?: string;
  totalInstallments: number;
  vendor: Vendor;
  category?: Category;
  tags: { tag: Tag }[];
  installments: PayableInstallment[];
  recurrence?: AccountRecurrenceSummary | null;
  recurrenceOccurrenceIndex?: number | null;
  createdAt: string;
}

export interface PayablesResponse {
  data: Payable[];
  total: number;
}

// ============================================================
// Validation Schema
// ============================================================

const paymentOnAccountSchema = createPaymentOnAccountSchema('pagamento');

export const payableSchema = z.object({
  amount: z.coerce.number().positive('Valor deve ser positivo'),
  firstDueDate: z.string().min(1, 'Data de vencimento é obrigatória'),
  vendorId: z.string().min(1, 'Fornecedor é obrigatório'),
  categoryId: z.string().optional(),
  tagIds: z.array(z.string()).optional(),
  notes: z.string().optional(),
  // Campos de parcelas
  installmentCount: z.coerce.number().int().min(1).max(120).optional(),
  dueDates: z.array(z.string()).optional(),
  // Campo de pagamento opcional
  payment: paymentOnAccountSchema.optional(),
});

export type PayableFormData = z.infer<typeof payableSchema> & {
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
  { value: 'PAID', label: 'Pago' },
] as const;

// ============================================================
// Utility Functions
// ============================================================

import { getTodayLocalInput } from '../../shared/utils/dateUtils';

export const getDefaultFormValues = (): PayableFormData => ({
  amount: 0,
  firstDueDate: getTodayLocalInput(),
  vendorId: '',
  categoryId: '',
  tagIds: [],
  notes: '',
  installmentCount: 1,
});
