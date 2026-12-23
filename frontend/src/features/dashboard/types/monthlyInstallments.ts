export type MonthlyInstallmentType = 'PAYABLE' | 'RECEIVABLE';

export interface MonthlyInstallmentTag {
  id: string;
  name: string;
  color: string | null;
}

export interface MonthlyInstallmentItem {
  installmentId: string;
  accountId: string;
  accountType: MonthlyInstallmentType;
  counterpartyId: string;
  counterpartyName: string;
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  daysUntilDue: number;
  status: 'PENDING' | 'PARTIAL';
  amount: number;
  settledAmount: number;
  pendingAmount: number;
  categoryName: string | null;
  categoryColor: string | null;
  tags: MonthlyInstallmentTag[];
}

export interface MonthlyInstallmentsResponse {
  type: MonthlyInstallmentType;
  totalPendingAmount: number;
  count: number;
  items: MonthlyInstallmentItem[];
}
