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
import {
  usePayablePayments,
  usePaymentOperations,
} from '../../payments/hooks/usePayments';
import { QuickPaymentDialog } from '../../payments/components';
import type { Payable, PayableFormData, PayableInstallment } from '../types';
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

export const PayablesPage: React.FC = () => {
  // State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [payableToAppendInstallments, setPayableToAppendInstallments] =
    useState<Payable | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteInstallmentDialogOpen, setDeleteInstallmentDialogOpen] =
    useState(false);
  const [editInstallmentDialogOpen, setEditInstallmentDialogOpen] =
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
  const [selectedPayable, setSelectedPayable] = useState<Payable | null>(null);
  const [duplicatePayable, setDuplicatePayable] = useState<Payable | null>(
    null
  );
  const [batchSelection, setBatchSelection] = useState<
    Map<string, BatchSelectableItem>
  >(() => new Map());
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const [selectedInstallment, setSelectedInstallment] =
    useState<PayableInstallment | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilters = parseAccountFiltersFromSearchParams(
    searchParams,
    'vendorId'
  );
  const [statusFilter, setStatusFilter] = useState<string[]>(
    initialFilters.status
  );
  const [vendorFilter, setVendorFilter] = useState<string | null>(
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
  const [installmentTagFilters, setInstallmentTagFilters] = useState<string[]>(
    initialFilters.installmentTagIds
  );
  const [nextDueMonth, setNextDueMonth] = useState<string | null>(
    initialFilters.nextDueMonth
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
            : vendorFilter,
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
        'vendorId'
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
      vendorFilter,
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
    const vendorIdParam = searchParams.get('vendorId');

    if (!accountIdParam && !installmentIdParam) {
      return;
    }

    if (vendorIdParam) {
      setVendorFilter(vendorIdParam);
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
        entityId: vendorFilter,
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
      vendorFilter,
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

  const handleDuplicate = useCallback((payable: Payable) => {
    setSelectedPayable(null);
    setDuplicatePayable(payable);
    setDialogOpen(true);
  }, []);

  const dueRange = getDueDateRangeForPreset(duePreset);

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
    setDialogOpen(false);
    setSelectedPayable(null);
    setDuplicatePayable(null);
  }, []);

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

  const handleCloseQuickPaymentDialog = useCallback(() => {
    setQuickPaymentDialogOpen(false);
    setSelectedInstallment(null);
    setOverpaymentConfirmOpen(false);
    setPendingPaymentData(null);
    setOverpaymentIssues([]);
  }, []);

  const handleClosePaymentHistoryDialog = useCallback(() => {
    setPaymentHistoryDialogOpen(false);
    // Don't clear selectedPayable here to keep the data loaded
  }, []);

  const {
    submitPayable,
    deleteMutation,
    deleteInstallmentMutation,
    appendInstallmentsMutation,
    updateInstallmentMutation,
    isSubmitting,
    isDeleting,
    isDeletingInstallment,
  } = usePayableOperations({
    onCreateSuccess: handleCloseDialog,
    onUpdateSuccess: handleCloseDialog,
    onDeleteSuccess: handleCloseDeleteDialog,
    onDeleteInstallmentSuccess: handleCloseDeleteInstallmentDialog,
    onAppendInstallmentsSuccess: handleCloseAppendInstallmentsDialog,
    onUpdateInstallmentSuccess: handleCloseEditInstallmentDialog,
  });

  const { createMutation, isCreating } = usePaymentOperations({
    onCreateSuccess: handleCloseQuickPaymentDialog,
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

  const handleViewPayments = useCallback((payable: Payable) => {
    setSelectedPayable(payable);
    setPaymentHistoryDialogOpen(true);
  }, []);

  const handleStatusChange = useCallback(
    (status: string[]) => {
      setStatusFilter(status);
      syncFiltersToUrl({ status });
    },
    [syncFiltersToUrl]
  );

  const handleVendorChange = useCallback(
    (vendorId: string | null) => {
      setVendorFilter(vendorId);
      syncFiltersToUrl({ entityId: vendorId }, true);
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
    setVendorFilter(null);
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
    (data: PayableFormData) => {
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
            canRegisterPayment ? handleToggleBatchSelect : undefined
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
          onSubmit={handleSubmit}
          onClose={handleCloseDialog}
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

        <ConfirmDialog
          open={overpaymentConfirmOpen}
          title="Valor maior que o saldo da parcela"
          message={
            overpaymentIssues.length > 0
              ? `O valor informado excede o saldo pendente. Ao confirmar, o valor da parcela será ajustado para ${
                  overpaymentIssues.length > 1
                    ? 'os valores informados'
                    : 'o valor informado'
                } e o pagamento será registrado.`
              : 'O valor informado é maior que o saldo da parcela. Ao confirmar, o sistema ajustará o valor da parcela e registrará o pagamento.'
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

        {canRegisterPayment && (
          <>
            <BatchSelectionBar
              mode="payable"
              selectedItems={selectedBatchItems}
              hidden={batchDialogOpen}
              onClear={handleClearBatchSelection}
              onConfirm={() => setBatchDialogOpen(true)}
            />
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
          </>
        )}
      </Box>
    </AnimatedPage>
  );
};
