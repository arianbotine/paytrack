import { useState } from 'react';
import { STATUS_LABELS_RECEIVABLE } from '../../src/lib/formatters';
import {
  AccountListScreen,
  type AccountListFilterOption,
} from '../../src/shared/components/AccountListScreen';
import { CreateReceivableSheet } from '../../src/features/receivables/components/CreateReceivableSheet';
import { ReceivableCard } from '../../src/features/receivables/components/ReceivableCard';
import {
  useReceivables,
  type ReceivableStatusFilter,
} from '../../src/features/receivables/use-receivables';
import { useReceiveInstallment } from '../../src/features/receivables/use-receive-installment';
import { useReceivable } from '../../src/features/receivables/use-receivable';
import { useUpdateReceivableInstallment } from '../../src/features/receivables/use-update-receivable-installment';
import { useCustomers } from '../../src/features/customers/use-customers';
import type { ReceivableListItem } from '../../src/lib/types';

const FILTER_OPTIONS: AccountListFilterOption[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'PENDING', label: STATUS_LABELS_RECEIVABLE.PENDING },
  { value: 'PARTIAL', label: STATUS_LABELS_RECEIVABLE.PARTIAL },
  { value: 'PAID', label: STATUS_LABELS_RECEIVABLE.PAID },
];

export default function ReceivablesScreen() {
  const [statusFilter, setStatusFilter] =
    useState<ReceivableStatusFilter>('ALL');
  const [nextDueMonth, setNextDueMonth] = useState<string | null>(null);
  const [customerFilter, setCustomerFilter] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedReceivable, setSelectedReceivable] =
    useState<ReceivableListItem | null>(null);
  const [editingReceivable, setEditingReceivable] =
    useState<ReceivableListItem | null>(null);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  const customersQuery = useCustomers(customerSearch || undefined);
  const query = useReceivables({
    status: statusFilter,
    nextDueMonth,
    customerId: customerFilter?.id ?? null,
  });
  const receiveMutation = useReceiveInstallment(() =>
    setSelectedReceivable(null)
  );
  const receivableDetailQuery = useReceivable(editingReceivable?.id);
  const updateInstallmentMutation = useUpdateReceivableInstallment(() =>
    setEditingReceivable(null)
  );

  const editingInstallment = editingReceivable?.nextInstallmentId
    ? (receivableDetailQuery.data?.installments.find(
        i => i.id === editingReceivable.nextInstallmentId
      ) ?? null)
    : null;

  const allItems = query.data?.pages.flatMap(p => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return (
    <AccountListScreen
      title="A Receber"
      fabColor="#16A34A"
      emptyAllDescription="Não há contas a receber cadastradas."
      emptyStatusDescription={status =>
        `Nenhuma conta com status "${STATUS_LABELS_RECEIVABLE[status as keyof typeof STATUS_LABELS_RECEIVABLE]}".`
      }
      filterOptions={FILTER_OPTIONS}
      statusFilter={statusFilter}
      onStatusFilterChange={setStatusFilter}
      nextDueMonth={nextDueMonth}
      onNextDueMonthChange={setNextDueMonth}
      monthPickerOpen={monthPickerOpen}
      onMonthPickerOpenChange={setMonthPickerOpen}
      counterpartyFilterLabel="Devedor"
      counterpartyFilter={customerFilter}
      onCounterpartyFilterChange={setCustomerFilter}
      counterpartyPickerOpen={customerPickerOpen}
      onCounterpartyPickerOpenChange={setCustomerPickerOpen}
      counterpartyPickerTitle="Filtrar por devedor"
      counterpartySearchPlaceholder="Buscar devedor..."
      counterpartyItems={customersQuery.data?.items ?? []}
      counterpartyLoading={customersQuery.isLoading}
      onCounterpartySearchChange={setCustomerSearch}
      items={allItems}
      total={total}
      isLoading={query.isLoading}
      isError={query.isError}
      isRefetching={query.isRefetching}
      hasNextPage={query.hasNextPage}
      isFetchingNextPage={query.isFetchingNextPage}
      onRefetch={() => query.refetch()}
      onFetchNextPage={() => query.fetchNextPage()}
      renderCard={item => (
        <ReceivableCard
          item={item}
          onReceive={setSelectedReceivable}
          onEdit={setEditingReceivable}
        />
      )}
      paymentModalVisible={!!selectedReceivable}
      paymentModalTitle={`Receber — ${selectedReceivable?.customerName || 'Sem cliente'}`}
      paymentModalDefaultAmount={selectedReceivable?.nextDueAmount ?? undefined}
      paymentModalConfirmLabel="Registrar Recebimento"
      paymentModalLoading={receiveMutation.isPending}
      onPaymentModalClose={() => setSelectedReceivable(null)}
      onPaymentModalConfirm={(
        amount,
        method,
        paymentDate,
        adjustInstallmentAmount
      ) => {
        if (!selectedReceivable?.nextInstallmentId) return;
        receiveMutation.mutate({
          receivableId: selectedReceivable.id,
          installmentId: selectedReceivable.nextInstallmentId,
          amount,
          paymentMethod: method,
          paymentDate,
          adjustInstallmentAmount,
        });
      }}
      editSheetVisible={!!editingReceivable}
      editingInstallment={editingInstallment}
      editSheetLoadingDetail={receivableDetailQuery.isFetching}
      editSheetLoading={updateInstallmentMutation.isPending}
      onEditSheetClose={() => setEditingReceivable(null)}
      onEditSheetSubmit={data => {
        if (!editingReceivable?.nextInstallmentId) return;
        updateInstallmentMutation.mutate({
          receivableId: editingReceivable.id,
          installmentId: editingReceivable.nextInstallmentId,
          data,
        });
      }}
      onOpenCreateSheet={() => setCreateSheetOpen(true)}
      createSheet={
        <CreateReceivableSheet
          visible={createSheetOpen}
          onClose={() => setCreateSheetOpen(false)}
        />
      }
    />
  );
}
