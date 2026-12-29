import React from 'react';
import { AccountsTable } from '../../../shared/components/AccountsTable';
import type {
  AccountSortBy,
  AccountSortOrder,
} from '../../../shared/hooks/useAccounts';
import type { BatchSelectableItem } from '../../../shared/utils/batchSelection';
import type { GoogleCalendarStatusResponse } from '../../integrations/services/integrationsService';
import type { AccountRecurrenceSummary } from '../../../shared/utils/recurrenceUtils';
import type { Payable, PayableInstallment } from '../types';

interface PayablesTableProps {
  payables: Payable[];
  isLoading: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  onEdit: (payable: Payable) => void;
  onDelete: (payable: Payable) => void;
  onPayment: (item: Payable | PayableInstallment) => void;
  onViewPayments?: (payable: Payable) => void;
  onDeleteInstallment?: (
    payable: Payable,
    installment: PayableInstallment
  ) => void;
  onEditInstallment?: (
    payable: Payable,
    installment: PayableInstallment
  ) => void;
  onAppendInstallments?: (payable: Payable) => void;
  onUpdateInstallment?: (
    payable: Payable,
    installment: PayableInstallment,
    newAmount: number
  ) => Promise<unknown> | void;
  onUpdateInstallmentDueDate?: (
    payable: Payable,
    installment: PayableInstallment,
    newDueDate: string
  ) => Promise<unknown> | void;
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
  onDuplicate?: (payable: Payable) => void;
  selectedBatchIds?: ReadonlySet<string>;
  onToggleBatchSelect?: (item: BatchSelectableItem) => void;
  calendarStatus?: GoogleCalendarStatusResponse;
  onAddCalendarReminder?: (payable: Payable) => void;
  onRemoveCalendarReminder?: (
    payable: Payable,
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

export const PayablesTable: React.FC<PayablesTableProps> = ({
  payables,
  ...rest
}) => (
  <AccountsTable
    mode="payable"
    accounts={payables}
    getCounterpartyName={account => account.vendor.name}
    getAccountSettledAmount={account => account.paidAmount}
    getInstallmentSettledAmount={installment => installment.paidAmount}
    {...rest}
  />
);
