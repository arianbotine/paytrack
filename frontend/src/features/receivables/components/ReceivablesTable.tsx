import React from 'react';
import { AccountsTable } from '../../../shared/components/AccountsTable';
import type {
  AccountSortBy,
  AccountSortOrder,
} from '../../../shared/hooks/useAccounts';
import type { BatchSelectableItem } from '../../../shared/utils/batchSelection';
import type { GoogleCalendarStatusResponse } from '../../integrations/services/integrationsService';
import type { AccountRecurrenceSummary } from '../../../shared/utils/recurrenceUtils';
import type { Receivable, ReceivableInstallment } from '../types';

interface ReceivablesTableProps {
  receivables: Receivable[];
  isLoading: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  onEdit: (receivable: Receivable) => void;
  onDelete: (receivable: Receivable) => void;
  onPayment: (item: Receivable | ReceivableInstallment) => void;
  onViewPayments?: (receivable: Receivable) => void;
  onDeleteInstallment?: (
    receivable: Receivable,
    installment: ReceivableInstallment
  ) => void;
  onUpdateInstallment?: (
    receivable: Receivable,
    installment: ReceivableInstallment,
    newAmount: number
  ) => Promise<unknown> | void;
  onUpdateInstallmentDueDate?: (
    receivable: Receivable,
    installment: ReceivableInstallment,
    newDueDate: string
  ) => Promise<unknown> | void;
  onEditInstallment?: (
    receivable: Receivable,
    installment: ReceivableInstallment
  ) => void;
  onAppendInstallments?: (receivable: Receivable) => void;
  focusedAccountId?: string | null;
  focusedInstallmentId?: string | null;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canRegisterPayment?: boolean;
  canManageInstallments?: boolean;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  onCreateAccount?: () => void;
  sortBy?: AccountSortBy;
  sortOrder?: AccountSortOrder;
  onSortChange?: (sortBy: AccountSortBy) => void;
  onDuplicate?: (receivable: Receivable) => void;
  selectedBatchIds?: ReadonlySet<string>;
  onToggleBatchSelect?: (item: BatchSelectableItem) => void;
  calendarStatus?: GoogleCalendarStatusResponse;
  onAddCalendarReminder?: (receivable: Receivable) => void;
  onRemoveCalendarReminder?: (
    receivable: Receivable,
    removableCount: number
  ) => void;
  onCancelRecurrence?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onDeleteRecurrence?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onSubscribeRecurrenceCalendar?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string,
    eligibleFutureCount: number
  ) => void;
  onUnsubscribeRecurrenceCalendar?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onSyncRecurrenceCalendarPending?: (recurrenceId: string) => void;
  syncingRecurrenceId?: string | null;
}

export const ReceivablesTable: React.FC<ReceivablesTableProps> = ({
  receivables,
  ...rest
}) => (
  <AccountsTable
    mode="receivable"
    accounts={receivables}
    getCounterpartyName={account => account.customer.name}
    getAccountSettledAmount={account => account.receivedAmount}
    getInstallmentSettledAmount={installment => installment.receivedAmount}
    {...rest}
  />
);
