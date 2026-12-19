import React, { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Alert } from '@mui/material';
import { AnimatedPage } from '../../../shared/components';
import { PageHeader } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { PaymentHistoryDialog } from '../../../shared/components/PaymentHistoryDialog';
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
  const [selectedInstallment, setSelectedInstallment] =
    useState<ReceivableInstallment | null>(null);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [customerFilter, setCustomerFilter] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [tagFilters, setTagFilters] = useState<string[]>([]);
  const [showOverdueOnly, setShowOverdueOnly] = useState(false);
  const [nextDueMonth, setNextDueMonth] = useState<string | null>(null);
  const [installmentTagFilters, setInstallmentTagFilters] = useState<string[]>(
    []
  );
  const [editInstallmentDialogOpen, setEditInstallmentDialogOpen] =
    useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [editingReceivable, setEditingReceivable] = useState<Receivable | null>(
    null
  );
  const [focusedAccountId, setFocusedAccountId] = useState<string | null>(null);
  const [focusedInstallmentId, setFocusedInstallmentId] = useState<
    string | null
  >(null);

  useEffect(() => {
    const customerIdParam = searchParams.get('customerId');
    const accountIdParam = searchParams.get('accountId');
    const installmentIdParam = searchParams.get('installmentId');

    if (!customerIdParam && !accountIdParam && !installmentIdParam) {
      return;
    }

    if (customerIdParam) {
      setCustomerFilter(customerIdParam);
    }
    setStatusFilter([]);
    setCategoryFilter(null);
    setTagFilters([]);
    setInstallmentTagFilters([]);
    setShowOverdueOnly(false);
    setNextDueMonth(null);
    setFocusedAccountId(accountIdParam);
    setFocusedInstallmentId(installmentIdParam);
  }, [searchParams]);

  // Helper para calcular data de ontem em formato YYYY-MM-DD
  const getYesterdayDate = (): string => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0];
  };

  // Queries
  const {
    data: receivables,
    isLoading,
    error,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useReceivables({
    status: statusFilter,
    customerId: customerFilter,
    categoryId: categoryFilter,
    tagIds: tagFilters,
    installmentTagIds: installmentTagFilters,
    installmentDueDateTo: showOverdueOnly ? getYesterdayDate() : undefined,
    nextDueMonth: nextDueMonth || undefined,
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

  const handleStatusChange = useCallback((status: string[]) => {
    setStatusFilter(status);
  }, []);

  const clearFocusParams = useCallback(() => {
    setFocusedAccountId(null);
    setFocusedInstallmentId(null);
    if (
      searchParams.has('customerId') ||
      searchParams.has('accountId') ||
      searchParams.has('installmentId')
    ) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleCustomerChange = useCallback(
    (customerId: string | null) => {
      setCustomerFilter(customerId);
      clearFocusParams();
    },
    [clearFocusParams]
  );

  const handleCategoryChange = useCallback((categoryId: string | null) => {
    setCategoryFilter(categoryId);
  }, []);

  const handleTagsChange = useCallback((tagIds: string[]) => {
    setTagFilters(tagIds);
  }, []);

  const handleInstallmentTagsChange = useCallback((tagIds: string[]) => {
    setInstallmentTagFilters(tagIds);
  }, []);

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
    (
      receivable: Receivable,
      installment: ReceivableInstallment,
      newAmount: number
    ) => {
      updateInstallmentMutation.mutate({
        accountId: receivable.id,
        installmentId: installment.id,
        data: { amount: newAmount },
      });
    },
    [updateInstallmentMutation]
  );

  const handleUpdateInstallmentDueDate = useCallback(
    (
      receivable: Receivable,
      installment: ReceivableInstallment,
      newDueDate: string
    ) => {
      updateInstallmentMutation.mutate({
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

  return (
    <AnimatedPage>
      <Box>
        <PageHeader
          title="Contas a Receber"
          subtitle="Gerencie seus recebimentos"
          action={{ label: 'Nova Conta', onClick: () => handleOpenDialog() }}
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
          showOverdueOnly={showOverdueOnly}
          onShowOverdueOnlyChange={setShowOverdueOnly}
          nextDueMonth={nextDueMonth}
          onNextDueMonthChange={setNextDueMonth}
          installmentTagFilters={installmentTagFilters}
          onInstallmentTagsChange={handleInstallmentTagsChange}
        />

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            Erro ao carregar contas a receber: {error.message}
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
        />

        <ReceivableFormDialog
          open={dialogOpen}
          receivable={selectedReceivable}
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
            selectedReceivable?.receivedAmount &&
            selectedReceivable.receivedAmount > 0
              ? `ATENÇÃO: Esta conta possui pagamentos registrados. A exclusão é IRREVERSÍVEL e removerá permanentemente todos os dados relacionados, incluindo histórico de pagamentos. Tem certeza que deseja prosseguir?`
              : `Tem certeza que deseja excluir a conta de "${selectedReceivable?.customer.name}"? Esta ação não pode ser desfeita.`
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
          title="Valor maior que a conta"
          message={
            overpaymentIssues.length > 0
              ? `O valor informado é maior que o saldo da conta. Se continuar, o sistema vai atualizar o valor da parcela para ${
                  overpaymentIssues.length > 1
                    ? 'os valores informados'
                    : 'o valor informado'
                } e registrar o recebimento. Deseja confirmar?`
              : 'O valor informado é maior que o saldo da conta. Se continuar, o sistema vai atualizar o valor da parcela e registrar o recebimento. Deseja confirmar?'
          }
          confirmLabel="Confirmar e Registrar"
          onConfirm={handleConfirmOverpayment}
          onCancel={handleCancelOverpayment}
          isLoading={isCreating}
        />

        <PaymentHistoryDialog
          open={paymentHistoryDialogOpen}
          onClose={handleClosePaymentHistoryDialog}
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
            nextOpenReceivableInstallment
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
      </Box>
    </AnimatedPage>
  );
};
