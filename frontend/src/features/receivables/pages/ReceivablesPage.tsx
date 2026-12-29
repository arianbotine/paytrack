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
  ReceivablesTable,
  ReceivableFormDialog,
  ReceivableFilters,
  EditInstallmentDialog,
} from '../components';
import {
  useReceivables,
  useCustomers,
  useReceivableCategories,
  useTags,
  useReceivableOperations,
} from '../hooks/useReceivables';
import { useReceivablePayments } from '../../payments/hooks/usePayments';
import { QuickPaymentDialog } from '../../payments/components';
import type {
  Receivable,
  ReceivableFormData,
  ReceivableInstallment,
} from '../types';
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

export const ReceivablesPage: React.FC = () => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formResetSignal, setFormResetSignal] = useState(0);
  const keepDialogOpenAfterCreateRef = useRef(false);
  const [receivableToAppendInstallments, setReceivableToAppendInstallments] =
    useState<Receivable | null>(null);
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
  const [paymentHistoryDialogOpen, setPaymentHistoryDialogOpen] =
    useState(false);
  const [quickPaymentDialogOpen, setQuickPaymentDialogOpen] = useState(false);
  const [selectedReceivable, setSelectedReceivable] =
    useState<Receivable | null>(null);
  const [duplicateReceivable, setDuplicateReceivable] =
    useState<Receivable | null>(null);
  const [selectedInstallment, setSelectedInstallment] =
    useState<ReceivableInstallment | null>(null);
  const [editInstallmentDialogOpen, setEditInstallmentDialogOpen] =
    useState(false);
  const [editingReceivable, setEditingReceivable] = useState<Receivable | null>(
    null
  );

  const {
    statusFilter,
    entityFilter: customerFilter,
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
    handleEntityChange: handleCustomerChange,
    handleCategoryChange,
    handleTagsChange,
    handleInstallmentTagsChange,
    handleDuePresetChange,
    handleSearchChange,
    handleSortChange,
    handleNextDueMonthChange,
    handleClearAllFilters,
  } = useAccountWorkbenchFilters('customerId');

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

  const handleOpenSingleCalendarDialog = useCallback(
    (receivable: Receivable) => {
      setCalendarTargetAccounts([
        {
          id: receivable.id,
          counterpartyName: receivable.customer.name,
          installments: receivable.installments,
        },
      ]);
      setCalendarClearSelectionOnSuccess(false);
      setCalendarDialogOpen(true);
    },
    []
  );

  const handleDuplicate = useCallback((receivable: Receivable) => {
    setSelectedReceivable(null);
    setDuplicateReceivable(receivable);
    setDialogOpen(true);
  }, []);

  const {
    data: receivables,
    total: totalReceivables,
    summary: receivablesSummary,
    isLoading,
    isFetching,
    error,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useReceivables({
    status: statusFilter,
    customerId: customerFilter,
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

  const { data: customers = [] } = useCustomers();
  const { data: categories = [] } = useReceivableCategories();
  const { data: tags = [] } = useTags();

  // Payment history - only fetch when dialog is open
  const { data: payments = [], isLoading: isLoadingPayments } =
    useReceivablePayments(
      paymentHistoryDialogOpen ? selectedReceivable?.id : undefined
    );

  // Mutations
  const handleCloseDialog = useCallback(() => {
    keepDialogOpenAfterCreateRef.current = false;
    setDialogOpen(false);
    setSelectedReceivable(null);
    setDuplicateReceivable(null);
  }, []);

  const handleCreateSuccess = useCallback(() => {
    if (keepDialogOpenAfterCreateRef.current) {
      keepDialogOpenAfterCreateRef.current = false;
      setSelectedReceivable(null);
      setDuplicateReceivable(null);
      setFormResetSignal(prev => prev + 1);
      return;
    }
    handleCloseDialog();
  }, [handleCloseDialog]);

  const handleCloseAppendInstallmentsDialog = useCallback(() => {
    setReceivableToAppendInstallments(null);
  }, []);

  const handleCloseDeleteDialog = useCallback(() => {
    setDeleteDialogOpen(false);
    setSelectedReceivable(null);
  }, []);

  const handleCloseDeleteInstallmentDialog = useCallback(() => {
    setDeleteInstallmentDialogOpen(false);
    setSelectedReceivable(null);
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

  const handleViewPayments = useCallback((receivable: Receivable) => {
    setSelectedReceivable(receivable);
    setPaymentHistoryDialogOpen(true);
  }, []);

  const handleClosePaymentHistoryDialog = useCallback(() => {
    setPaymentHistoryDialogOpen(false);
  }, []);

  const handlePaymentHistoryExited = useCallback(() => {
    setSelectedReceivable(null);
  }, []);

  const {
    submitReceivable,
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
  } = useReceivableOperations({
    onCreateSuccess: handleCreateSuccess,
    onUpdateSuccess: handleCloseDialog,
    onDeleteSuccess: handleCloseDeleteDialog,
    onDeleteInstallmentSuccess: handleCloseDeleteInstallmentDialog,
    onAppendInstallmentsSuccess: handleCloseAppendInstallmentsDialog,
    onUpdateInstallmentSuccess: () => {
      setEditInstallmentDialogOpen(false);
      setEditingReceivable(null);
      setSelectedInstallment(null);
    },
    onCancelRecurrenceSuccess: () => setRecurrenceToCancel(null),
    onDeleteRecurrenceSuccess: () => setRecurrenceToDelete(null),
  });

  const handleOpenDialog = useCallback((receivable?: Receivable) => {
    setSelectedReceivable(receivable || null);
    setDialogOpen(true);
  }, []);

  const handleDelete = useCallback((receivable: Receivable) => {
    setSelectedReceivable(receivable);
    setDeleteDialogOpen(true);
  }, []);

  const handlePayment = useCallback(
    (item: Receivable | ReceivableInstallment) => {
      if ('installmentNumber' in item) {
        // It's an installment - open quick payment dialog
        setSelectedInstallment(item);
        setQuickPaymentDialogOpen(true);
      } else if (item.installments && item.installments.length > 0) {
        // It's a receivable, use the first installment
        setSelectedInstallment(item.installments[0]);
        setQuickPaymentDialogOpen(true);
      }
    },
    []
  );

  const handleSubmit = useCallback(
    (data: ReceivableFormData, options?: AccountFormSubmitOptions) => {
      keepDialogOpenAfterCreateRef.current = Boolean(
        !selectedReceivable && options?.keepOpen
      );
      submitReceivable(data, selectedReceivable?.id);
    },
    [submitReceivable, selectedReceivable]
  );

  const confirmDelete = useCallback(() => {
    if (selectedReceivable) {
      deleteMutation.mutate(selectedReceivable.id);
    }
  }, [deleteMutation, selectedReceivable]);

  const handleDeleteInstallment = useCallback(
    (receivable: Receivable, installment: ReceivableInstallment) => {
      setSelectedReceivable(receivable);
      setSelectedInstallment(installment);
      setDeleteInstallmentDialogOpen(true);
    },
    []
  );

  const handleOpenAppendInstallmentsDialog = useCallback(
    (receivable: Receivable) => {
      setReceivableToAppendInstallments(receivable);
    },
    []
  );

  const handleAppendInstallmentsSubmit = useCallback(
    (data: AppendInstallmentsPayload) => {
      if (receivableToAppendInstallments) {
        appendInstallmentsMutation.mutate({
          accountId: receivableToAppendInstallments.id,
          data,
        });
      }
    },
    [appendInstallmentsMutation, receivableToAppendInstallments]
  );

  const confirmDeleteInstallment = useCallback(() => {
    if (selectedReceivable && selectedInstallment) {
      deleteInstallmentMutation.mutate({
        accountId: selectedReceivable.id,
        installmentId: selectedInstallment.id,
      });
    }
  }, [deleteInstallmentMutation, selectedReceivable, selectedInstallment]);

  const handleUpdateInstallment = useCallback(
    async (
      receivable: Receivable,
      installment: ReceivableInstallment,
      newAmount: number
    ) => {
      await updateInstallmentMutation.mutateAsync({
        accountId: receivable.id,
        installmentId: installment.id,
        data: { amount: newAmount },
      });
    },
    [updateInstallmentMutation]
  );

  const handleUpdateInstallmentDueDate = useCallback(
    async (
      receivable: Receivable,
      installment: ReceivableInstallment,
      newDueDate: string
    ) => {
      await updateInstallmentMutation.mutateAsync({
        accountId: receivable.id,
        installmentId: installment.id,
        data: { dueDate: newDueDate },
      });
    },
    [updateInstallmentMutation]
  );

  const handleEditInstallment = useCallback(
    (receivable: Receivable, installment: ReceivableInstallment) => {
      setEditingReceivable(receivable);
      setSelectedInstallment(installment);
      setEditInstallmentDialogOpen(true);
    },
    []
  );

  const handleEditInstallmentSubmit = useCallback(
    (data: {
      amount?: number;
      dueDate?: string;
      notes?: string;
      tagIds?: string[];
    }) => {
      if (editingReceivable && selectedInstallment) {
        updateInstallmentMutation.mutate({
          accountId: editingReceivable.id,
          installmentId: selectedInstallment.id,
          data,
        });
      }
    },
    [updateInstallmentMutation, editingReceivable, selectedInstallment]
  );

  const nextOpenReceivableInstallment = selectedReceivable?.installments?.find(
    installment =>
      installment.status !== 'PAID' &&
      installment.amount - installment.receivedAmount > 0
  );

  const handleAddPaymentFromHistory = useCallback(() => {
    if (!nextOpenReceivableInstallment) return;
    setPaymentHistoryDialogOpen(false);
    handlePayment(nextOpenReceivableInstallment);
  }, [nextOpenReceivableInstallment, handlePayment]);

  const receivableInstallmentCount = receivableToAppendInstallments
    ? getInstallmentSequenceLength(
        receivableToAppendInstallments.installments,
        receivableToAppendInstallments.totalInstallments
      )
    : 0;

  const hasActiveFilters =
    statusFilter.length > 0 ||
    Boolean(customerFilter) ||
    Boolean(categoryFilter) ||
    tagFilters.length > 0 ||
    installmentTagFilters.length > 0 ||
    Boolean(duePreset) ||
    Boolean(searchFilter.trim()) ||
    Boolean(nextDueMonth);

  const receivableHasSettledAmount = Boolean(
    selectedReceivable?.receivedAmount && selectedReceivable.receivedAmount > 0
  );

  return (
    <AnimatedPage>
      <Box>
        <PageHeader
          title="Contas a Receber"
          subtitle="Gerencie seus recebimentos"
          action={
            canCreate
              ? { label: 'Nova Conta', onClick: () => handleOpenDialog() }
              : undefined
          }
        />

        <ReceivableFilters
          statusFilter={statusFilter}
          onStatusChange={handleStatusChange}
          customerFilter={customerFilter}
          onCustomerChange={handleCustomerChange}
          customers={customers}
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
          mode="receivable"
          summary={receivablesSummary}
          loadedCount={receivables.length}
          totalCount={totalReceivables}
          isLoading={isLoading}
          isRefreshing={isFetching && !isLoading && !isFetchingNextPage}
          onRefresh={() => void refetch()}
        />

        {isFetching && !isLoading && !isFetchingNextPage && (
          <LinearProgress
            aria-label="Atualizando contas a receber"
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
            Não foi possível carregar as contas a receber. Tente novamente em
            instantes.
          </Alert>
        )}

        <ReceivablesTable
          receivables={receivables}
          isLoading={isLoading}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={fetchNextPage}
          onEdit={handleOpenDialog}
          onDelete={handleDelete}
          onPayment={handlePayment}
          onViewPayments={handleViewPayments}
          onDeleteInstallment={handleDeleteInstallment}
          onUpdateInstallment={handleUpdateInstallment}
          onUpdateInstallmentDueDate={handleUpdateInstallmentDueDate}
          onEditInstallment={handleEditInstallment}
          onAppendInstallments={handleOpenAppendInstallmentsDialog}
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
                    counterpartyName: account.customer.name,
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

        <ReceivableFormDialog
          open={dialogOpen}
          receivable={selectedReceivable}
          duplicateFrom={duplicateReceivable}
          canCreateCounterparty={canCreate}
          customers={customers}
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
                    ? `${recurrenceToCancel.recurrence.stats?.futurePendingCount} conta(s) futura(s) em aberto serão removidas automaticamente, mantendo contas recebidas ou já vencidas no histórico.`
                    : 'Nenhuma conta futura em aberto será removida; as contas já recebidas ou vencidas permanecerão no histórico.'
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
              ? `Tem certeza que deseja excluir a série recorrente de "${recurrenceToDelete.counterpartyName}" e todas as suas contas em aberto? Se alguma conta da série já tiver recebimento registrado, a exclusão geral será bloqueada para preservar o histórico.`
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
                } de "${accountToRemoveCalendar.counterpartyName}" do seu Google Calendar? Os eventos já recebidos ou passados permanecem no histórico e você pode adicionar novamente quando quiser.`
              : ''
          }
          confirmLabel="Remover lembretes"
          loadingLabel="Removendo..."
          confirmColor="warning"
          onConfirm={() => {
            if (accountToRemoveCalendar) {
              removeAccountCalendarMutation.mutate(
                {
                  accountType: 'receivable',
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
              ? `Deseja cancelar a inscrição dos lembretes de "${recurrenceToUnsubscribeCalendar.counterpartyName}"? Apenas os eventos futuros em aberto serão removidos do seu Google Calendar; os eventos já recebidos ou passados serão preservados no histórico.`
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
          title="Excluir Conta a Receber"
          message={
            receivableHasSettledAmount
              ? `Esta conta de "${selectedReceivable?.customer.name}" possui recebimentos registrados. A exclusão removerá permanentemente todos os dados e histórico vinculados.`
              : `Tem certeza que deseja excluir a conta de "${selectedReceivable?.customer.name}"? Esta ação não pode ser desfeita.`
          }
          details={
            receivableHasSettledAmount && selectedReceivable ? (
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
                    <strong>{formatCurrency(selectedReceivable.amount)}</strong>
                  </Typography>
                  <Typography
                    variant="body2"
                    color="error.main"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    Valor já recebido:{' '}
                    <strong>
                      {formatCurrency(selectedReceivable.receivedAmount)}
                    </strong>
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    Parcelas vinculadas:{' '}
                    <strong>
                      {selectedReceivable.installments?.length ??
                        selectedReceivable.totalInstallments}
                    </strong>
                  </Typography>
                </Stack>
              </Box>
            ) : undefined
          }
          requireAcknowledgeLabel={
            receivableHasSettledAmount
              ? 'Entendo que os recebimentos registrados serão excluídos permanentemente.'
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
          operationLabel="recebimento"
          onConfirm={handleConfirmOverpayment}
          onCancel={resetOverpayment}
          isLoading={isCreating}
        />

        <PaymentHistoryDialog
          open={paymentHistoryDialogOpen}
          onClose={handleClosePaymentHistoryDialog}
          onExited={handlePaymentHistoryExited}
          accountType="receivable"
          accountData={
            selectedReceivable
              ? {
                  id: selectedReceivable.id,
                  amount: selectedReceivable.amount,
                  paidAmount: selectedReceivable.receivedAmount,
                  entityName: selectedReceivable.customer.name,
                  status: selectedReceivable.status,
                }
              : null
          }
          payments={payments}
          isLoading={isLoadingPayments}
          onAddPayment={
            canRegisterPayment && nextOpenReceivableInstallment
              ? handleAddPaymentFromHistory
              : undefined
          }
        />

        <QuickPaymentDialog
          open={quickPaymentDialogOpen}
          installment={selectedInstallment}
          type="RECEIVABLE"
          isSubmitting={isCreating}
          onSubmit={handleQuickPaymentSubmit}
          onClose={handleCloseQuickPaymentDialog}
        />

        <EditInstallmentDialog
          open={editInstallmentDialogOpen}
          installment={selectedInstallment}
          receivable={editingReceivable}
          tags={tags}
          isSubmitting={updateInstallmentMutation.isPending}
          onSubmit={handleEditInstallmentSubmit}
          onClose={() => {
            setEditInstallmentDialogOpen(false);
            setEditingReceivable(null);
            setSelectedInstallment(null);
          }}
        />

        <AppendInstallmentsDialog
          open={!!receivableToAppendInstallments}
          accountType="receivable"
          accountName={receivableToAppendInstallments?.customer.name || ''}
          currentAmount={receivableToAppendInstallments?.amount || 0}
          currentInstallmentCount={receivableInstallmentCount}
          lastDueDate={
            receivableToAppendInstallments?.installments.reduce<string | null>(
              (latest, installment) =>
                !latest || installment.dueDate > latest
                  ? installment.dueDate
                  : latest,
              null
            ) || null
          }
          maxInstallmentCount={Math.max(0, 120 - receivableInstallmentCount)}
          isSubmitting={appendInstallmentsMutation.isPending}
          onSubmit={handleAppendInstallmentsSubmit}
          onClose={handleCloseAppendInstallmentsDialog}
        />

        {(canRegisterPayment || isCalendarActive) && (
          <BatchSelectionBar
            mode="receivable"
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
                      .map(id => receivables.find(r => r.id === id))
                      .filter((r): r is Receivable => Boolean(r))
                      .map(r => ({
                        id: r.id,
                        counterpartyName: r.customer.name,
                        installments: r.installments,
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
            mode="receivable"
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
          accountType="receivable"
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
