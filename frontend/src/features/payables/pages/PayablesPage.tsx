import React, { useState, useCallback, useRef } from 'react';
import { Box, Alert, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { AnimatedPage } from '../../../shared/components';
import { PageHeader } from '../../../shared/components/PageHeader';
import { AccountSummaryBar } from '../../../shared/components/AccountSummaryBar';
import { BatchSelectionBar } from '../../../shared/components/BatchSelectionBar';
import { BatchPaymentDialog } from '../../../shared/components/BatchPaymentDialog';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { OverpaymentConfirmDialog } from '../../../shared/components/OverpaymentConfirmDialog';
import { PaymentHistoryDialog } from '../../../shared/components/PaymentHistoryDialog';
import { useAccountPermissions } from '../../../shared/hooks/useAccountPermissions';
import { useAccountWorkbenchFilters } from '../../../shared/hooks/useAccountWorkbenchFilters';
import { useOverpaymentConfirmation } from '../../../shared/hooks/useOverpaymentConfirmation';
import {
  AppendInstallmentsDialog,
  type AppendInstallmentsPayload,
} from '../../../shared/components/AppendInstallmentsDialog';
import {
  PayablesTable,
  PayableFormDialog,
  PayableFilters,
  EditInstallmentDialog,
} from '../components';
import {
  usePayables,
  useVendors,
  useCategories,
  useTags,
  usePayableOperations,
  usePayableInstallmentItems,
  usePayableInstallmentItemOperations,
} from '../hooks/usePayables';
import { usePayablePayments } from '../../payments/hooks/usePayments';
import { QuickPaymentDialog } from '../../payments/components';
import type { Payable, PayableFormData, PayableInstallment } from '../types';
import type { AccountFormSubmitOptions } from '../../../shared/components/AccountFormDialog';
import { getInstallmentSequenceLength } from '../../../shared/utils/installmentUtils';
import type { AccountRecurrenceSummary } from '../../../shared/utils/recurrenceUtils';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import {
  useGoogleCalendarIntegration,
  useRemoveAccountCalendarReminders,
  useSyncRecurrenceCalendarPending,
  useUnsubscribeRecurrenceCalendar,
} from '../../integrations/hooks/useGoogleCalendarIntegration';
import {
  AddAccountCalendarReminderDialog,
  type CalendarTargetAccount,
} from '../../integrations/components/AddAccountCalendarReminderDialog';
import { SubscribeRecurrenceCalendarDialog } from '../../integrations/components/SubscribeRecurrenceCalendarDialog';

export const PayablesPage: React.FC = () => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formResetSignal, setFormResetSignal] = useState(0);
  const keepDialogOpenAfterCreateRef = useRef(false);
  const [payableToAppendInstallments, setPayableToAppendInstallments] =
    useState<Payable | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteInstallmentDialogOpen, setDeleteInstallmentDialogOpen] =
    useState(false);
  const [recurrenceToCancel, setRecurrenceToCancel] = useState<{
    recurrence: AccountRecurrenceSummary;
    counterpartyName: string;
  } | null>(null);
  const [recurrenceToDelete, setRecurrenceToDelete] = useState<{
    recurrence: AccountRecurrenceSummary;
    counterpartyName: string;
  } | null>(null);
  const [recurrenceToSubscribeCalendar, setRecurrenceToSubscribeCalendar] =
    useState<{
      recurrence: AccountRecurrenceSummary;
      counterpartyName: string;
      eligibleFutureCount: number;
    } | null>(null);
  const [recurrenceToUnsubscribeCalendar, setRecurrenceToUnsubscribeCalendar] =
    useState<{
      recurrence: AccountRecurrenceSummary;
      counterpartyName: string;
    } | null>(null);
  const [accountToRemoveCalendar, setAccountToRemoveCalendar] = useState<{
    accountId: string;
    counterpartyName: string;
    removableCount: number;
  } | null>(null);
  const unsubscribeRecurrenceCalendarMutation =
    useUnsubscribeRecurrenceCalendar();
  const removeAccountCalendarMutation = useRemoveAccountCalendarReminders();
  const syncRecurrenceCalendarPendingMutation =
    useSyncRecurrenceCalendarPending();
  const [editInstallmentDialogOpen, setEditInstallmentDialogOpen] =
    useState(false);
  const [paymentHistoryDialogOpen, setPaymentHistoryDialogOpen] =
    useState(false);
  const [quickPaymentDialogOpen, setQuickPaymentDialogOpen] = useState(false);
  const [selectedPayable, setSelectedPayable] = useState<Payable | null>(null);
  const [duplicatePayable, setDuplicatePayable] = useState<Payable | null>(
    null
  );
  const [selectedInstallment, setSelectedInstallment] =
    useState<PayableInstallment | null>(null);

  const {
    statusFilter,
    entityFilter: vendorFilter,
    categoryFilter,
    tagFilters,
    installmentTagFilters,
    duePreset,
    nextDueMonth,
    searchFilter,
    sortBy,
    sortOrder,
    focusedAccountId,
    focusedInstallmentId,
    dueRange,
    batchDialogOpen,
    setBatchDialogOpen,
    selectedBatchIds,
    selectedBatchItems,
    handleToggleBatchSelect,
    handleClearBatchSelection,
    handleStatusChange,
    handleEntityChange: handleVendorChange,
    handleCategoryChange,
    handleTagsChange,
    handleInstallmentTagsChange,
    handleDuePresetChange,
    handleSearchChange,
    handleSortChange,
    handleNextDueMonthChange,
    handleClearAllFilters,
  } = useAccountWorkbenchFilters('vendorId');

  const {
    canCreate,
    canEdit,
    canDelete,
    canRegisterPayment,
    canManageInstallments,
  } = useAccountPermissions();

  const { data: calendarStatus } = useGoogleCalendarIntegration();
  const isCalendarActive = Boolean(
    calendarStatus?.configured && calendarStatus.status === 'ACTIVE'
  );
  const [calendarDialogOpen, setCalendarDialogOpen] = useState(false);
  const [calendarTargetAccounts, setCalendarTargetAccounts] = useState<
    CalendarTargetAccount[]
  >([]);
  const [calendarClearSelectionOnSuccess, setCalendarClearSelectionOnSuccess] =
    useState(false);

  const handleOpenSingleCalendarDialog = useCallback((payable: Payable) => {
    setCalendarTargetAccounts([
      {
        id: payable.id,
        counterpartyName: payable.vendor.name,
        installments: payable.installments,
      },
    ]);
    setCalendarClearSelectionOnSuccess(false);
    setCalendarDialogOpen(true);
  }, []);

  const handleDuplicate = useCallback((payable: Payable) => {
    setSelectedPayable(null);
    setDuplicatePayable(payable);
    setDialogOpen(true);
  }, []);

  const {
    data: payables,
    total: totalPayables,
    summary: payablesSummary,
    isLoading,
    isFetching,
    error,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = usePayables({
    status: statusFilter,
    vendorId: vendorFilter,
    categoryId: categoryFilter,
    tagIds: tagFilters,
    installmentTagIds: installmentTagFilters,
    installmentDueDateFrom: dueRange.from,
    installmentDueDateTo: dueRange.to,
    nextDueMonth: !duePreset && nextDueMonth ? nextDueMonth : undefined,
    search: searchFilter || undefined,
    sortBy,
    sortOrder,
  });

  const { data: vendors = [] } = useVendors();
  const { data: categories = [] } = useCategories();
  const { data: tags = [] } = useTags();

  const {
    data: installmentItemsResponse,
    isLoading: isLoadingInstallmentItems,
  } = usePayableInstallmentItems(
    selectedPayable?.id,
    selectedInstallment?.id,
    editInstallmentDialogOpen
  );

  // Payment history query - only fetch when dialog is open
  const { data: payments = [], isLoading: isLoadingPayments } =
    usePayablePayments(
      paymentHistoryDialogOpen ? selectedPayable?.id : undefined
    );

  // Mutations
  const handleCloseDialog = useCallback(() => {
    keepDialogOpenAfterCreateRef.current = false;
    setDialogOpen(false);
    setSelectedPayable(null);
    setDuplicatePayable(null);
  }, []);

  const handleCreateSuccess = useCallback(() => {
    if (keepDialogOpenAfterCreateRef.current) {
      keepDialogOpenAfterCreateRef.current = false;
      setSelectedPayable(null);
      setDuplicatePayable(null);
      setFormResetSignal(prev => prev + 1);
      return;
    }
    handleCloseDialog();
  }, [handleCloseDialog]);

  const handleCloseAppendInstallmentsDialog = useCallback(() => {
    setPayableToAppendInstallments(null);
  }, []);

  const handleCloseDeleteDialog = useCallback(() => {
    setDeleteDialogOpen(false);
    setSelectedPayable(null);
  }, []);

  const handleCloseDeleteInstallmentDialog = useCallback(() => {
    setDeleteInstallmentDialogOpen(false);
    setSelectedPayable(null);
    setSelectedInstallment(null);
  }, []);

  const handleCloseEditInstallmentDialog = useCallback(() => {
    setEditInstallmentDialogOpen(false);
    setSelectedPayable(null);
    setSelectedInstallment(null);
  }, []);

  const handlePaymentDialogDismiss = useCallback(() => {
    setQuickPaymentDialogOpen(false);
    setSelectedInstallment(null);
  }, []);

  const {
    isCreating,
    overpaymentConfirmOpen,
    overpaymentIssues,
    resetOverpayment,
    handleQuickPaymentSubmit,
    handleConfirmOverpayment,
  } = useOverpaymentConfirmation(handlePaymentDialogDismiss);

  const handleCloseQuickPaymentDialog = useCallback(() => {
    handlePaymentDialogDismiss();
    resetOverpayment();
  }, [handlePaymentDialogDismiss, resetOverpayment]);

  const handleClosePaymentHistoryDialog = useCallback(() => {
    setPaymentHistoryDialogOpen(false);
    // Don't clear selectedPayable here to keep the data loaded
  }, []);

  const {
    submitPayable,
    calendarReminderError,
    clearCalendarReminderError,
    deleteMutation,
    cancelRecurrenceMutation,
    deleteRecurrenceMutation,
    deleteInstallmentMutation,
    appendInstallmentsMutation,
    updateInstallmentMutation,
    isSubmitting,
    isDeleting,
    isCancellingRecurrence,
    isDeletingRecurrence,
    isDeletingInstallment,
  } = usePayableOperations({
    onCreateSuccess: handleCreateSuccess,
    onUpdateSuccess: handleCloseDialog,
    onDeleteSuccess: handleCloseDeleteDialog,
    onDeleteInstallmentSuccess: handleCloseDeleteInstallmentDialog,
    onAppendInstallmentsSuccess: handleCloseAppendInstallmentsDialog,
    onUpdateInstallmentSuccess: handleCloseEditInstallmentDialog,
    onCancelRecurrenceSuccess: () => setRecurrenceToCancel(null),
    onDeleteRecurrenceSuccess: () => setRecurrenceToDelete(null),
  });

  const {
    createMutation: createInstallmentItemMutation,
    updateMutation: updateInstallmentItemMutation,
    deleteMutation: deleteInstallmentItemMutation,
    isMutating: isMutatingInstallmentItems,
  } = usePayableInstallmentItemOperations();

  // Handlers
  const handleOpenDialog = useCallback((payable?: Payable) => {
    setSelectedPayable(payable || null);
    setDialogOpen(true);
  }, []);

  const handleDelete = useCallback((payable: Payable) => {
    setSelectedPayable(payable);
    setDeleteDialogOpen(true);
  }, []);

  const handlePayment = useCallback((item: Payable | PayableInstallment) => {
    if ('installmentNumber' in item) {
      // It's an installment - open quick payment dialog
      setSelectedInstallment(item);
      setQuickPaymentDialogOpen(true);
    } else if (item.installments && item.installments.length > 0) {
      // It's a payable, use the first installment
      setSelectedInstallment(item.installments[0]);
      setQuickPaymentDialogOpen(true);
    }
  }, []);

  const handleViewPayments = useCallback((payable: Payable) => {
    setSelectedPayable(payable);
    setPaymentHistoryDialogOpen(true);
  }, []);

  const handleSubmit = useCallback(
    (data: PayableFormData, options?: AccountFormSubmitOptions) => {
      keepDialogOpenAfterCreateRef.current = Boolean(
        !selectedPayable && options?.keepOpen
      );
      submitPayable(data, selectedPayable?.id);
    },
    [submitPayable, selectedPayable]
  );

  const confirmDelete = useCallback(() => {
    if (selectedPayable) {
      deleteMutation.mutate(selectedPayable.id);
    }
  }, [deleteMutation, selectedPayable]);

  const handleDeleteInstallment = useCallback(
    (payable: Payable, installment: PayableInstallment) => {
      setSelectedPayable(payable);
      setSelectedInstallment(installment);
      setDeleteInstallmentDialogOpen(true);
    },
    []
  );

  const handleOpenAppendInstallmentsDialog = useCallback((payable: Payable) => {
    setPayableToAppendInstallments(payable);
  }, []);

  const handleAppendInstallmentsSubmit = useCallback(
    (data: AppendInstallmentsPayload) => {
      if (payableToAppendInstallments) {
        appendInstallmentsMutation.mutate({
          accountId: payableToAppendInstallments.id,
          data,
        });
      }
    },
    [appendInstallmentsMutation, payableToAppendInstallments]
  );

  const handleEditInstallment = useCallback(
    (payable: Payable, installment: PayableInstallment) => {
      setSelectedPayable(payable);
      setSelectedInstallment(installment);
      setEditInstallmentDialogOpen(true);
    },
    []
  );

  const confirmDeleteInstallment = useCallback(() => {
    if (selectedPayable && selectedInstallment) {
      deleteInstallmentMutation.mutate({
        accountId: selectedPayable.id,
        installmentId: selectedInstallment.id,
      });
    }
  }, [deleteInstallmentMutation, selectedPayable, selectedInstallment]);

  const handleUpdateInstallment = useCallback(
    async (
      payable: Payable,
      installment: PayableInstallment,
      newAmount: number
    ) => {
      await updateInstallmentMutation.mutateAsync({
        accountId: payable.id,
        installmentId: installment.id,
        data: { amount: newAmount },
      });
    },
    [updateInstallmentMutation]
  );

  const handleUpdateInstallmentDueDate = useCallback(
    async (
      payable: Payable,
      installment: PayableInstallment,
      newDueDate: string
    ) => {
      await updateInstallmentMutation.mutateAsync({
        accountId: payable.id,
        installmentId: installment.id,
        data: { dueDate: newDueDate },
      });
    },
    [updateInstallmentMutation]
  );

  const handleEditInstallmentSubmit = useCallback(
    (data: {
      amount?: number;
      dueDate?: string;
      notes?: string;
      tagIds?: string[];
    }) => {
      if (selectedPayable && selectedInstallment) {
        updateInstallmentMutation.mutate({
          accountId: selectedPayable.id,
          installmentId: selectedInstallment.id,
          data,
        });
      }
    },
    [updateInstallmentMutation, selectedPayable, selectedInstallment]
  );

  const handleCreateInstallmentItem = useCallback(
    async (data: {
      description: string;
      amount: number;
      tagIds?: string[];
      categoryId?: string;
      splitCount?: number;
      forceAdjustInstallmentAmount?: boolean;
    }) => {
      if (!selectedPayable || !selectedInstallment) return;

      await createInstallmentItemMutation.mutateAsync({
        payableId: selectedPayable.id,
        installmentId: selectedInstallment.id,
        data,
      });
    },
    [createInstallmentItemMutation, selectedPayable, selectedInstallment]
  );

  const handleUpdateInstallmentItem = useCallback(
    (
      itemId: string,
      data: {
        description?: string;
        amount?: number;
        tagIds?: string[];
        categoryId?: string | null;
      }
    ) => {
      if (!selectedPayable || !selectedInstallment) return;

      updateInstallmentItemMutation.mutate({
        payableId: selectedPayable.id,
        installmentId: selectedInstallment.id,
        itemId,
        data,
      });
    },
    [updateInstallmentItemMutation, selectedPayable, selectedInstallment]
  );

  const handleDeleteInstallmentItem = useCallback(
    (itemId: string) => {
      if (!selectedPayable || !selectedInstallment) return;

      deleteInstallmentItemMutation.mutate({
        payableId: selectedPayable.id,
        installmentId: selectedInstallment.id,
        itemId,
      });
    },
    [deleteInstallmentItemMutation, selectedPayable, selectedInstallment]
  );

  const nextOpenPayableInstallment = selectedPayable?.installments?.find(
    installment =>
      installment.status !== 'PAID' &&
      installment.amount - installment.paidAmount > 0
  );

  const handleAddPaymentFromHistory = useCallback(() => {
    if (!nextOpenPayableInstallment) return;
    setPaymentHistoryDialogOpen(false);
    handlePayment(nextOpenPayableInstallment);
  }, [nextOpenPayableInstallment, handlePayment]);

  const payableInstallmentCount = payableToAppendInstallments
    ? getInstallmentSequenceLength(
        payableToAppendInstallments.installments,
        payableToAppendInstallments.totalInstallments
      )
    : 0;

  const hasActiveFilters =
    statusFilter.length > 0 ||
    Boolean(vendorFilter) ||
    Boolean(categoryFilter) ||
    tagFilters.length > 0 ||
    installmentTagFilters.length > 0 ||
    Boolean(duePreset) ||
    Boolean(searchFilter.trim()) ||
    Boolean(nextDueMonth);

  const payableHasSettledAmount = Boolean(
    selectedPayable?.paidAmount && selectedPayable.paidAmount > 0
  );

  return (
    <AnimatedPage>
      <Box>
        <PageHeader
          title="Contas a Pagar"
          subtitle="Gerencie suas obrigações financeiras"
          action={
            canCreate
              ? { label: 'Nova Conta', onClick: () => handleOpenDialog() }
              : undefined
          }
        />

        <PayableFilters
          statusFilter={statusFilter}
          onStatusChange={handleStatusChange}
          vendorFilter={vendorFilter}
          onVendorChange={handleVendorChange}
          vendors={vendors}
          categoryFilter={categoryFilter}
          onCategoryChange={handleCategoryChange}
          categories={categories}
          tagFilters={tagFilters}
          onTagsChange={handleTagsChange}
          tags={tags}
          duePreset={duePreset}
          onDuePresetChange={handleDuePresetChange}
          searchFilter={searchFilter}
          onSearchChange={handleSearchChange}
          nextDueMonth={nextDueMonth}
          onNextDueMonthChange={handleNextDueMonthChange}
          onClearAll={handleClearAllFilters}
          installmentTagFilters={installmentTagFilters}
          onInstallmentTagsChange={handleInstallmentTagsChange}
        />

        <AccountSummaryBar
          mode="payable"
          summary={payablesSummary}
          loadedCount={payables.length}
          totalCount={totalPayables}
          isLoading={isLoading}
          isRefreshing={isFetching && !isLoading && !isFetchingNextPage}
          onRefresh={() => void refetch()}
        />

        {isFetching && !isLoading && !isFetchingNextPage && (
          <LinearProgress
            aria-label="Atualizando contas a pagar"
            sx={{ mb: 1.5, borderRadius: 1 }}
          />
        )}

        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={() => refetch()}>
                Tentar novamente
              </Button>
            }
          >
            Não foi possível carregar as contas a pagar. Tente novamente em
            instantes.
          </Alert>
        )}

        <PayablesTable
          payables={payables}
          isLoading={isLoading}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={fetchNextPage}
          onEdit={handleOpenDialog}
          onDelete={handleDelete}
          onPayment={handlePayment}
          onViewPayments={handleViewPayments}
          onDeleteInstallment={handleDeleteInstallment}
          onAppendInstallments={handleOpenAppendInstallmentsDialog}
          onEditInstallment={handleEditInstallment}
          onUpdateInstallment={handleUpdateInstallment}
          onUpdateInstallmentDueDate={handleUpdateInstallmentDueDate}
          focusedAccountId={focusedAccountId}
          focusedInstallmentId={focusedInstallmentId}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          canRegisterPayment={canRegisterPayment}
          canManageInstallments={canManageInstallments}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearAllFilters}
          onCreateAccount={canCreate ? () => handleOpenDialog() : undefined}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          onDuplicate={canCreate ? handleDuplicate : undefined}
          selectedBatchIds={selectedBatchIds}
          onToggleBatchSelect={
            canRegisterPayment || isCalendarActive
              ? handleToggleBatchSelect
              : undefined
          }
          calendarStatus={calendarStatus}
          onAddCalendarReminder={
            isCalendarActive ? handleOpenSingleCalendarDialog : undefined
          }
          onRemoveCalendarReminder={
            calendarStatus?.configured &&
            calendarStatus.status !== 'DISCONNECTED'
              ? (account, removableCount) =>
                  setAccountToRemoveCalendar({
                    accountId: account.id,
                    counterpartyName: account.vendor.name,
                    removableCount,
                  })
              : undefined
          }
          onCancelRecurrence={(recurrence, counterpartyName) =>
            setRecurrenceToCancel({ recurrence, counterpartyName })
          }
          onDeleteRecurrence={(recurrence, counterpartyName) =>
            setRecurrenceToDelete({ recurrence, counterpartyName })
          }
          onSubscribeRecurrenceCalendar={(
            recurrence,
            counterpartyName,
            eligibleFutureCount
          ) =>
            setRecurrenceToSubscribeCalendar({
              recurrence,
              counterpartyName,
              eligibleFutureCount,
            })
          }
          onUnsubscribeRecurrenceCalendar={(recurrence, counterpartyName) =>
            setRecurrenceToUnsubscribeCalendar({ recurrence, counterpartyName })
          }
          onSyncRecurrenceCalendarPending={recurrenceId =>
            syncRecurrenceCalendarPendingMutation.mutate(recurrenceId)
          }
          syncingRecurrenceId={
            syncRecurrenceCalendarPendingMutation.isPending
              ? (syncRecurrenceCalendarPendingMutation.variables ?? null)
              : null
          }
        />

        <PayableFormDialog
          open={dialogOpen}
          payable={selectedPayable}
          duplicateFrom={duplicatePayable}
          canCreateCounterparty={canCreate}
          vendors={vendors}
          categories={categories}
          tags={tags}
          isSubmitting={isSubmitting}
          resetSignal={formResetSignal}
          calendarReminderError={calendarReminderError}
          onClearCalendarReminderError={clearCalendarReminderError}
          onSubmit={handleSubmit}
          onClose={handleCloseDialog}
        />

        <ConfirmDialog
          open={Boolean(recurrenceToCancel)}
          title="Cancelar recorrência permanentemente?"
          message={
            recurrenceToCancel
              ? `Ao cancelar a recorrência de "${recurrenceToCancel.counterpartyName}", ela será encerrada de forma permanente e não poderá ser reativada depois (caso precise novamente, será necessário criar uma nova conta recorrente). ${
                  (recurrenceToCancel.recurrence.stats?.futurePendingCount ??
                    0) > 0
                    ? `${recurrenceToCancel.recurrence.stats?.futurePendingCount} conta(s) futura(s) em aberto serão removidas automaticamente, mantendo contas pagas ou já vencidas no histórico.`
                    : 'Nenhuma conta futura em aberto será removida; as contas já pagas ou vencidas permanecerão no histórico.'
                }`
              : ''
          }
          requireAcknowledgeLabel="Entendo que esta recorrência não poderá ser reativada."
          confirmLabel="Cancelar recorrência"
          loadingLabel="Cancelando recorrência..."
          confirmColor="warning"
          onConfirm={() => {
            if (recurrenceToCancel) {
              cancelRecurrenceMutation.mutate(recurrenceToCancel.recurrence.id);
            }
          }}
          onCancel={() => setRecurrenceToCancel(null)}
          isLoading={isCancellingRecurrence}
        />

        <ConfirmDialog
          open={Boolean(recurrenceToDelete)}
          title="Excluir série recorrente"
          message={
            recurrenceToDelete
              ? `Tem certeza que deseja excluir a série recorrente de "${recurrenceToDelete.counterpartyName}" e todas as suas contas em aberto? Se alguma conta da série já tiver pagamento registrado, a exclusão geral será bloqueada para preservar o histórico.`
              : ''
          }
          confirmLabel="Excluir série"
          loadingLabel="Excluindo série recorrente..."
          confirmColor="error"
          onConfirm={() => {
            if (recurrenceToDelete) {
              deleteRecurrenceMutation.mutate(recurrenceToDelete.recurrence.id);
            }
          }}
          onCancel={() => setRecurrenceToDelete(null)}
          isLoading={isDeletingRecurrence}
        />

        <SubscribeRecurrenceCalendarDialog
          open={Boolean(recurrenceToSubscribeCalendar)}
          recurrence={recurrenceToSubscribeCalendar?.recurrence ?? null}
          counterpartyName={
            recurrenceToSubscribeCalendar?.counterpartyName ?? ''
          }
          eligibleFutureCount={
            recurrenceToSubscribeCalendar?.eligibleFutureCount ?? 0
          }
          statusData={calendarStatus}
          onClose={() => setRecurrenceToSubscribeCalendar(null)}
        />

        <ConfirmDialog
          open={Boolean(accountToRemoveCalendar)}
          title="Remover do Google Calendar"
          message={
            accountToRemoveCalendar
              ? `Deseja remover ${
                  accountToRemoveCalendar.removableCount === 1
                    ? '1 lembrete futuro em aberto'
                    : `${accountToRemoveCalendar.removableCount} lembretes futuros em aberto`
                } de "${accountToRemoveCalendar.counterpartyName}" do seu Google Calendar? Os eventos já pagos ou passados permanecem no histórico e você pode adicionar novamente quando quiser.`
              : ''
          }
          confirmLabel="Remover lembretes"
          loadingLabel="Removendo..."
          confirmColor="warning"
          onConfirm={() => {
            if (accountToRemoveCalendar) {
              removeAccountCalendarMutation.mutate(
                {
                  accountType: 'payable',
                  accountId: accountToRemoveCalendar.accountId,
                },
                {
                  onSuccess: () => setAccountToRemoveCalendar(null),
                }
              );
            }
          }}
          onCancel={() => setAccountToRemoveCalendar(null)}
          isLoading={removeAccountCalendarMutation.isPending}
        />

        <ConfirmDialog
          open={Boolean(recurrenceToUnsubscribeCalendar)}
          title="Cancelar inscrição no Google Calendar"
          message={
            recurrenceToUnsubscribeCalendar
              ? `Deseja cancelar a inscrição dos lembretes de "${recurrenceToUnsubscribeCalendar.counterpartyName}"? Apenas os eventos futuros em aberto serão removidos do seu Google Calendar; os eventos já pagos ou passados serão preservados no histórico.`
              : ''
          }
          confirmLabel="Cancelar inscrição"
          loadingLabel="Cancelando inscrição..."
          confirmColor="warning"
          onConfirm={() => {
            if (recurrenceToUnsubscribeCalendar) {
              unsubscribeRecurrenceCalendarMutation.mutate(
                recurrenceToUnsubscribeCalendar.recurrence.id,
                {
                  onSuccess: () => setRecurrenceToUnsubscribeCalendar(null),
                }
              );
            }
          }}
          onCancel={() => setRecurrenceToUnsubscribeCalendar(null)}
          isLoading={unsubscribeRecurrenceCalendarMutation.isPending}
        />

        <ConfirmDialog
          open={deleteDialogOpen}
          title="Excluir Conta a Pagar"
          message={
            payableHasSettledAmount
              ? `Esta conta de "${selectedPayable?.vendor.name}" possui pagamentos registrados. A exclusão removerá permanentemente todos os dados e histórico vinculados.`
              : `Tem certeza que deseja excluir a conta de "${selectedPayable?.vendor.name}"? Esta ação não pode ser desfeita.`
          }
          details={
            payableHasSettledAmount && selectedPayable ? (
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  border: 1,
                  borderColor: 'error.light',
                  bgcolor: 'background.default',
                }}
              >
                <Stack spacing={0.5}>
                  <Typography
                    variant="body2"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    Valor total:{' '}
                    <strong>{formatCurrency(selectedPayable.amount)}</strong>
                  </Typography>
                  <Typography
                    variant="body2"
                    color="error.main"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    Valor já pago:{' '}
                    <strong>
                      {formatCurrency(selectedPayable.paidAmount)}
                    </strong>
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    Parcelas vinculadas:{' '}
                    <strong>
                      {selectedPayable.installments?.length ??
                        selectedPayable.totalInstallments}
                    </strong>
                  </Typography>
                </Stack>
              </Box>
            ) : undefined
          }
          requireAcknowledgeLabel={
            payableHasSettledAmount
              ? 'Entendo que os pagamentos registrados serão excluídos permanentemente.'
              : undefined
          }
          confirmLabel="Excluir"
          onConfirm={confirmDelete}
          onCancel={handleCloseDeleteDialog}
          isLoading={isDeleting}
        />

        <ConfirmDialog
          open={deleteInstallmentDialogOpen}
          title="Excluir Parcela"
          message={`Tem certeza que deseja excluir a parcela ${selectedInstallment?.installmentNumber}/${selectedInstallment?.totalInstallments} no valor de ${selectedInstallment ? formatCurrency(selectedInstallment.amount) : ''}? O valor total da conta será recalculado.`}
          confirmLabel="Excluir Parcela"
          onConfirm={confirmDeleteInstallment}
          onCancel={handleCloseDeleteInstallmentDialog}
          isLoading={isDeletingInstallment}
        />

        <OverpaymentConfirmDialog
          open={overpaymentConfirmOpen}
          issues={overpaymentIssues}
          operationLabel="pagamento"
          onConfirm={handleConfirmOverpayment}
          onCancel={resetOverpayment}
          isLoading={isCreating}
        />

        <PaymentHistoryDialog
          open={paymentHistoryDialogOpen}
          onClose={handleClosePaymentHistoryDialog}
          accountType="payable"
          accountData={
            selectedPayable
              ? {
                  id: selectedPayable.id,
                  amount: selectedPayable.amount,
                  paidAmount: selectedPayable.paidAmount,
                  entityName: selectedPayable.vendor.name,
                  status: selectedPayable.status,
                }
              : null
          }
          payments={payments}
          isLoading={isLoadingPayments}
          onAddPayment={
            canRegisterPayment && nextOpenPayableInstallment
              ? handleAddPaymentFromHistory
              : undefined
          }
        />

        <QuickPaymentDialog
          open={quickPaymentDialogOpen}
          installment={selectedInstallment}
          type="PAYABLE"
          isSubmitting={isCreating}
          onSubmit={handleQuickPaymentSubmit}
          onClose={handleCloseQuickPaymentDialog}
        />

        <EditInstallmentDialog
          open={editInstallmentDialogOpen}
          installment={selectedInstallment}
          payable={selectedPayable}
          tags={tags}
          categories={categories}
          isSubmitting={updateInstallmentMutation.isPending}
          installmentItems={installmentItemsResponse?.data || []}
          itemsSummary={installmentItemsResponse?.summary}
          isLoadingItems={isLoadingInstallmentItems}
          isMutatingItems={isMutatingInstallmentItems}
          onCreateItem={handleCreateInstallmentItem}
          onUpdateItem={handleUpdateInstallmentItem}
          onDeleteItem={handleDeleteInstallmentItem}
          onSubmit={handleEditInstallmentSubmit}
          onClose={handleCloseEditInstallmentDialog}
        />

        <AppendInstallmentsDialog
          open={!!payableToAppendInstallments}
          accountType="payable"
          accountName={payableToAppendInstallments?.vendor.name || ''}
          currentAmount={payableToAppendInstallments?.amount || 0}
          currentInstallmentCount={payableInstallmentCount}
          lastDueDate={
            payableToAppendInstallments?.installments.reduce<string | null>(
              (latest, installment) =>
                !latest || installment.dueDate > latest
                  ? installment.dueDate
                  : latest,
              null
            ) || null
          }
          maxInstallmentCount={Math.max(0, 120 - payableInstallmentCount)}
          isSubmitting={appendInstallmentsMutation.isPending}
          onSubmit={handleAppendInstallmentsSubmit}
          onClose={handleCloseAppendInstallmentsDialog}
        />

        {(canRegisterPayment || isCalendarActive) && (
          <BatchSelectionBar
            mode="payable"
            selectedItems={selectedBatchItems}
            hidden={batchDialogOpen || calendarDialogOpen}
            canRegisterPayment={canRegisterPayment}
            onClear={handleClearBatchSelection}
            onConfirm={
              canRegisterPayment ? () => setBatchDialogOpen(true) : undefined
            }
            onAddCalendarReminders={
              isCalendarActive
                ? () => {
                    const uniqueIds = Array.from(
                      new Set(selectedBatchItems.map(item => item.accountId))
                    );
                    const targets = uniqueIds
                      .map(id => payables.find(p => p.id === id))
                      .filter((p): p is Payable => Boolean(p))
                      .map(p => ({
                        id: p.id,
                        counterpartyName: p.vendor.name,
                        installments: p.installments,
                      }));
                    if (targets.length === 0) return;
                    setCalendarTargetAccounts(targets);
                    setCalendarClearSelectionOnSuccess(true);
                    setCalendarDialogOpen(true);
                  }
                : undefined
            }
          />
        )}

        {canRegisterPayment && (
          <BatchPaymentDialog
            open={batchDialogOpen}
            mode="payable"
            items={selectedBatchItems}
            onClose={() => setBatchDialogOpen(false)}
            onSuccess={() => {
              setBatchDialogOpen(false);
              handleClearBatchSelection();
            }}
          />
        )}

        <AddAccountCalendarReminderDialog
          open={calendarDialogOpen}
          accountType="payable"
          accounts={calendarTargetAccounts}
          statusData={calendarStatus}
          onClose={() => setCalendarDialogOpen(false)}
          onSuccess={() => {
            if (calendarClearSelectionOnSuccess) {
              handleClearBatchSelection();
            }
          }}
        />
      </Box>
    </AnimatedPage>
  );
};
