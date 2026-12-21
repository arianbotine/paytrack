import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Alert, Button, Stack, Typography } from '@mui/material';
import { AnimatedPage } from '../../../shared/components';
import { PageHeader } from '../../../shared/components/PageHeader';
import { AccountSummaryBar } from '../../../shared/components/AccountSummaryBar';
import { BatchSelectionBar } from '../../../shared/components/BatchSelectionBar';
import { BatchPaymentDialog } from '../../../shared/components/BatchPaymentDialog';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { PaymentHistoryDialog } from '../../../shared/components/PaymentHistoryDialog';
import { useAccountPermissions } from '../../../shared/hooks/useAccountPermissions';
import { useAuthStore } from '../../../lib/stores/authStore';
import {
  buildBatchContextKey,
  toggleBatchSelection,
  type BatchSelectableItem,
} from '../../../shared/utils/batchSelection';
import type {
  AccountSortBy,
  AccountSortOrder,
} from '../../../shared/hooks/useAccounts';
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
import {
  useReceivablePayments,
  usePaymentOperations,
} from '../../payments/hooks/usePayments';
import { QuickPaymentDialog } from '../../payments/components';
import type {
  Receivable,
  ReceivableFormData,
  ReceivableInstallment,
} from '../types';
import type { PaymentFormData } from '../../payments/types';
import { getInstallmentSequenceLength } from '../../../shared/utils/installmentUtils';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import {
  getDueDateRangeForPreset,
  parseAccountFiltersFromSearchParams,
  serializeAccountFiltersToSearchParams,
  type AccountListFilterState,
  type DueDatePreset,
} from '../../../shared/utils/filterSearchParams';

type OverpaymentIssue = {
  installmentId: string;
  installmentNumber: number;
  accountType: 'PAYABLE' | 'RECEIVABLE';
  currentAmount: number;
  currentPaidOrReceivedAmount: number;
  remainingAmount: number;
  allocationAmount: number;
  extraAmount: number;
};

export const ReceivablesPage: React.FC = () => {
  // State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [receivableToAppendInstallments, setReceivableToAppendInstallments] =
    useState<Receivable | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteInstallmentDialogOpen, setDeleteInstallmentDialogOpen] =
    useState(false);
  const [paymentHistoryDialogOpen, setPaymentHistoryDialogOpen] =
    useState(false);
  const [quickPaymentDialogOpen, setQuickPaymentDialogOpen] = useState(false);
  const [overpaymentConfirmOpen, setOverpaymentConfirmOpen] = useState(false);
  const [pendingPaymentData, setPendingPaymentData] =
    useState<PaymentFormData | null>(null);
  const [overpaymentIssues, setOverpaymentIssues] = useState<
    OverpaymentIssue[]
  >([]);
  const [selectedReceivable, setSelectedReceivable] =
    useState<Receivable | null>(null);
  const [duplicateReceivable, setDuplicateReceivable] =
    useState<Receivable | null>(null);
  const [batchSelection, setBatchSelection] = useState<
    Map<string, BatchSelectableItem>
  >(() => new Map());
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const [selectedInstallment, setSelectedInstallment] =
    useState<ReceivableInstallment | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilters = parseAccountFiltersFromSearchParams(
    searchParams,
    'customerId'
  );
  const [statusFilter, setStatusFilter] = useState<string[]>(
    initialFilters.status
  );
  const [customerFilter, setCustomerFilter] = useState<string | null>(
    initialFilters.entityId
  );
  const [categoryFilter, setCategoryFilter] = useState<string | null>(
    initialFilters.categoryId
  );
  const [tagFilters, setTagFilters] = useState<string[]>(initialFilters.tagIds);
  const [duePreset, setDuePreset] = useState<DueDatePreset | null>(
    initialFilters.duePreset
  );
  const [searchFilter, setSearchFilter] = useState<string>(
    initialFilters.search
  );
  const [sortBy, setSortBy] = useState<AccountSortBy>(initialFilters.sortBy);
  const [sortOrder, setSortOrder] = useState<AccountSortOrder>(
    initialFilters.sortOrder
  );
  const [nextDueMonth, setNextDueMonth] = useState<string | null>(
    initialFilters.nextDueMonth
  );
  const [installmentTagFilters, setInstallmentTagFilters] = useState<string[]>(
    initialFilters.installmentTagIds
  );
  const [editInstallmentDialogOpen, setEditInstallmentDialogOpen] =
    useState(false);
  const [editingReceivable, setEditingReceivable] = useState<Receivable | null>(
    null
  );
  const [focusedAccountId, setFocusedAccountId] = useState<string | null>(() =>
    searchParams.get('accountId')
  );
  const [focusedInstallmentId, setFocusedInstallmentId] = useState<
    string | null
  >(() => searchParams.get('installmentId'));

  const syncFiltersToUrl = useCallback(
    (nextPartial: Partial<AccountListFilterState>, clearFocus = false) => {
      const nextPreset =
        nextPartial.duePreset !== undefined ? nextPartial.duePreset : duePreset;
      const merged: AccountListFilterState = {
        status: nextPartial.status ?? statusFilter,
        entityId:
          nextPartial.entityId !== undefined
            ? nextPartial.entityId
            : customerFilter,
        categoryId:
          nextPartial.categoryId !== undefined
            ? nextPartial.categoryId
            : categoryFilter,
        tagIds: nextPartial.tagIds ?? tagFilters,
        installmentTagIds:
          nextPartial.installmentTagIds ?? installmentTagFilters,
        duePreset: nextPreset,
        nextDueMonth:
          nextPartial.nextDueMonth !== undefined
            ? nextPartial.nextDueMonth
            : nextDueMonth,
        search:
          nextPartial.search !== undefined ? nextPartial.search : searchFilter,
        sortBy: nextPartial.sortBy ?? sortBy,
        sortOrder: nextPartial.sortOrder ?? sortOrder,
      };

      const nextParams = serializeAccountFiltersToSearchParams(
        searchParams,
        merged,
        'customerId'
      );

      if (clearFocus) {
        nextParams.delete('accountId');
        nextParams.delete('installmentId');
        setFocusedAccountId(null);
        setFocusedInstallmentId(null);
      }

      setSearchParams(nextParams, { replace: true });
    },
    [
      statusFilter,
      customerFilter,
      categoryFilter,
      tagFilters,
      installmentTagFilters,
      duePreset,
      nextDueMonth,
      searchFilter,
      sortBy,
      sortOrder,
      searchParams,
      setSearchParams,
    ]
  );

  useEffect(() => {
    const accountIdParam = searchParams.get('accountId');
    const installmentIdParam = searchParams.get('installmentId');
    const customerIdParam = searchParams.get('customerId');

    if (!accountIdParam && !installmentIdParam) {
      return;
    }

    if (customerIdParam) {
      setCustomerFilter(customerIdParam);
    }
    setFocusedAccountId(accountIdParam);
    setFocusedInstallmentId(installmentIdParam);
  }, [searchParams]);

  const {
    canCreate,
    canEdit,
    canDelete,
    canRegisterPayment,
    canManageInstallments,
  } = useAccountPermissions();
  const organizationId = useAuthStore(
    state => state.user?.currentOrganization?.id
  );

  const batchContextKey = useMemo(
    () =>
      buildBatchContextKey({
        organizationId,
        status: statusFilter,
        entityId: customerFilter,
        categoryId: categoryFilter,
        tagIds: tagFilters,
        installmentTagIds: installmentTagFilters,
        duePreset,
        nextDueMonth,
        search: searchFilter,
        sortBy,
        sortOrder,
      }),
    [
      organizationId,
      statusFilter,
      customerFilter,
      categoryFilter,
      tagFilters,
      installmentTagFilters,
      duePreset,
      nextDueMonth,
      searchFilter,
      sortBy,
      sortOrder,
    ]
  );

  useEffect(() => {
    setBatchSelection(prev => (prev.size > 0 ? new Map() : prev));
    setBatchDialogOpen(false);
  }, [batchContextKey]);

  const selectedBatchIds = useMemo(
    () => new Set(batchSelection.keys()),
    [batchSelection]
  );
  const selectedBatchItems = useMemo(
    () => Array.from(batchSelection.values()),
    [batchSelection]
  );

  const handleToggleBatchSelect = useCallback((item: BatchSelectableItem) => {
    setBatchSelection(prev => toggleBatchSelection(prev, item));
  }, []);

  const handleClearBatchSelection = useCallback(() => {
    setBatchSelection(new Map());
    setBatchDialogOpen(false);
  }, []);

  const handleDuplicate = useCallback((receivable: Receivable) => {
    setSelectedReceivable(null);
    setDuplicateReceivable(receivable);
    setDialogOpen(true);
  }, []);

  const dueRange = getDueDateRangeForPreset(duePreset);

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
    setDialogOpen(false);
    setSelectedReceivable(null);
    setDuplicateReceivable(null);
  }, []);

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

  const handleCloseQuickPaymentDialog = useCallback(() => {
    setQuickPaymentDialogOpen(false);
    setSelectedInstallment(null);
    setOverpaymentConfirmOpen(false);
    setPendingPaymentData(null);
    setOverpaymentIssues([]);
  }, []);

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
    deleteMutation,
    deleteInstallmentMutation,
    appendInstallmentsMutation,
    updateInstallmentMutation,
    isSubmitting,
    isDeleting,
    isDeletingInstallment,
  } = useReceivableOperations({
    onCreateSuccess: handleCloseDialog,
    onUpdateSuccess: handleCloseDialog,
    onDeleteSuccess: handleCloseDeleteDialog,
    onDeleteInstallmentSuccess: handleCloseDeleteInstallmentDialog,
    onAppendInstallmentsSuccess: handleCloseAppendInstallmentsDialog,
    onUpdateInstallmentSuccess: () => {
      setEditInstallmentDialogOpen(false);
      setEditingReceivable(null);
      setSelectedInstallment(null);
    },
  });

  const { createMutation, isCreating } = usePaymentOperations({
    onCreateSuccess: handleCloseQuickPaymentDialog,
  });

  // Handlers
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

  const handleQuickPaymentSubmit = useCallback(
    (data: PaymentFormData) => {
      createMutation.mutate(data, {
        onError: error => {
          const code = (error as { response?: { data?: { code?: string } } })
            ?.response?.data?.code;

          if (code === 'OVERPAYMENT_CONFIRMATION_REQUIRED') {
            const issues = (
              error as {
                response?: {
                  data?: { overpayments?: OverpaymentIssue[] };
                };
              }
            )?.response?.data?.overpayments;

            setPendingPaymentData(data);
            setOverpaymentIssues(issues ?? []);
            setOverpaymentConfirmOpen(true);
          }
        },
      });
    },
    [createMutation]
  );

  const handleConfirmOverpayment = useCallback(() => {
    if (!pendingPaymentData) return;

    createMutation.mutate({
      ...pendingPaymentData,
      confirmOverpayment: true,
    });
  }, [createMutation, pendingPaymentData]);

  const handleCancelOverpayment = useCallback(() => {
    setOverpaymentConfirmOpen(false);
    setPendingPaymentData(null);
    setOverpaymentIssues([]);
  }, []);

  const handleStatusChange = useCallback(
    (status: string[]) => {
      setStatusFilter(status);
      syncFiltersToUrl({ status });
    },
    [syncFiltersToUrl]
  );

  const handleCustomerChange = useCallback(
    (customerId: string | null) => {
      setCustomerFilter(customerId);
      syncFiltersToUrl({ entityId: customerId }, true);
    },
    [syncFiltersToUrl]
  );

  const handleCategoryChange = useCallback(
    (categoryId: string | null) => {
      setCategoryFilter(categoryId);
      syncFiltersToUrl({ categoryId });
    },
    [syncFiltersToUrl]
  );

  const handleTagsChange = useCallback(
    (tagIds: string[]) => {
      setTagFilters(tagIds);
      syncFiltersToUrl({ tagIds });
    },
    [syncFiltersToUrl]
  );

  const handleInstallmentTagsChange = useCallback(
    (tagIds: string[]) => {
      setInstallmentTagFilters(tagIds);
      syncFiltersToUrl({ installmentTagIds: tagIds });
    },
    [syncFiltersToUrl]
  );

  const handleDuePresetChange = useCallback(
    (preset: DueDatePreset | null) => {
      setDuePreset(preset);
      if (preset) {
        setNextDueMonth(null);
      }
      syncFiltersToUrl({
        duePreset: preset,
        nextDueMonth: preset ? null : nextDueMonth,
      });
    },
    [nextDueMonth, syncFiltersToUrl]
  );

  const handleSearchChange = useCallback(
    (search: string) => {
      setSearchFilter(search);
      syncFiltersToUrl({ search });
    },
    [syncFiltersToUrl]
  );

  const handleSortChange = useCallback(
    (column: AccountSortBy) => {
      const nextOrder: AccountSortOrder =
        sortBy === column
          ? sortOrder === 'asc'
            ? 'desc'
            : 'asc'
          : column === 'amount' || column === 'createdAt'
            ? 'desc'
            : 'asc';
      setSortBy(column);
      setSortOrder(nextOrder);
      syncFiltersToUrl({ sortBy: column, sortOrder: nextOrder });
    },
    [sortBy, sortOrder, syncFiltersToUrl]
  );

  const handleNextDueMonthChange = useCallback(
    (month: string | null) => {
      setNextDueMonth(month);
      if (month) {
        setDuePreset(null);
      }
      syncFiltersToUrl({
        nextDueMonth: month,
        duePreset: month ? null : duePreset,
      });
    },
    [duePreset, syncFiltersToUrl]
  );

  const handleClearAllFilters = useCallback(() => {
    setStatusFilter([]);
    setCustomerFilter(null);
    setCategoryFilter(null);
    setTagFilters([]);
    setInstallmentTagFilters([]);
    setDuePreset(null);
    setSearchFilter('');
    setNextDueMonth(null);
    syncFiltersToUrl(
      {
        status: [],
        entityId: null,
        categoryId: null,
        tagIds: [],
        installmentTagIds: [],
        duePreset: null,
        search: '',
        nextDueMonth: null,
      },
      true
    );
  }, [syncFiltersToUrl]);

  const handleSubmit = useCallback(
    (data: ReceivableFormData) => {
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

        <AccountSummaryBar
          mode="receivable"
          summary={receivablesSummary}
          loadedCount={receivables.length}
          totalCount={totalReceivables}
          isLoading={isLoading}
          isRefreshing={isFetching && !isLoading && !isFetchingNextPage}
          onRefresh={() => void refetch()}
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
            canRegisterPayment ? handleToggleBatchSelect : undefined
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
          onSubmit={handleSubmit}
          onClose={handleCloseDialog}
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

        <ConfirmDialog
          open={overpaymentConfirmOpen}
          title="Valor maior que o saldo da parcela"
          message={
            overpaymentIssues.length > 0
              ? `O valor informado excede o saldo pendente. Ao confirmar, o valor da parcela será ajustado para ${
                  overpaymentIssues.length > 1
                    ? 'os valores informados'
                    : 'o valor informado'
                } e o recebimento será registrado.`
              : 'O valor informado é maior que o saldo da parcela. Ao confirmar, o sistema ajustará o valor da parcela e registrará o recebimento.'
          }
          details={
            overpaymentIssues.length > 0 ? (
              <Stack spacing={1}>
                {overpaymentIssues.map(issue => (
                  <Box
                    key={issue.installmentId}
                    sx={{
                      p: 1.5,
                      borderRadius: 1.5,
                      border: 1,
                      borderColor: 'warning.light',
                      bgcolor: 'background.default',
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      Saldo atual:{' '}
                      <strong>{formatCurrency(issue.remainingAmount)}</strong>
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      Valor informado:{' '}
                      <strong>{formatCurrency(issue.allocationAmount)}</strong>
                    </Typography>
                    <Typography
                      variant="body2"
                      color="warning.dark"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      Acréscimo na parcela:{' '}
                      <strong>+{formatCurrency(issue.extraAmount)}</strong>
                    </Typography>
                  </Box>
                ))}
              </Stack>
            ) : undefined
          }
          confirmColor="warning"
          confirmLabel="Confirmar e Registrar"
          onConfirm={handleConfirmOverpayment}
          onCancel={handleCancelOverpayment}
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

        {canRegisterPayment && (
          <>
            <BatchSelectionBar
              mode="receivable"
              selectedItems={selectedBatchItems}
              hidden={batchDialogOpen}
              onClear={handleClearBatchSelection}
              onConfirm={() => setBatchDialogOpen(true)}
            />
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
          </>
        )}
      </Box>
    </AnimatedPage>
  );
};
