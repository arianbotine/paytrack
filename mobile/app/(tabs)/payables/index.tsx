import { useState } from 'react';
import { STATUS_LABELS } from '../../../src/lib/formatters';
import {
  AccountListScreen,
  type AccountListFilterOption,
} from '../../../src/shared/components/AccountListScreen';
import { CreatePayableSheet } from '../../../src/features/payables/components/CreatePayableSheet';
import { PayableCard } from '../../../src/features/payables/components/PayableCard';
import {
  usePayables,
  type PayableStatusFilter,
} from '../../../src/features/payables/use-payables';
import { usePayInstallment } from '../../../src/features/payables/use-pay-installment';
import { usePayable } from '../../../src/features/payables/use-payable';
import { useUpdatePayableInstallment } from '../../../src/features/payables/use-update-payable-installment';
import { useVendors } from '../../../src/features/vendors/use-vendors';
import type { PayableListItem } from '../../../src/lib/types';

const FILTER_OPTIONS: AccountListFilterOption[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'PENDING', label: STATUS_LABELS.PENDING },
  { value: 'PARTIAL', label: STATUS_LABELS.PARTIAL },
  { value: 'PAID', label: STATUS_LABELS.PAID },
];

export default function PayablesScreen() {
  const [statusFilter, setStatusFilter] = useState<PayableStatusFilter>('ALL');
  const [nextDueMonth, setNextDueMonth] = useState<string | null>(null);
  const [vendorFilter, setVendorFilter] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [vendorPickerOpen, setVendorPickerOpen] = useState(false);
  const [vendorSearch, setVendorSearch] = useState('');
  const [selectedPayable, setSelectedPayable] =
    useState<PayableListItem | null>(null);
  const [editingPayable, setEditingPayable] = useState<PayableListItem | null>(
    null
  );
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  const vendorsQuery = useVendors(vendorSearch || undefined);
  const query = usePayables({
    status: statusFilter,
    nextDueMonth,
    vendorId: vendorFilter?.id ?? null,
  });
  const payMutation = usePayInstallment(() => setSelectedPayable(null));
  const payableDetailQuery = usePayable(editingPayable?.id);
  const updateInstallmentMutation = useUpdatePayableInstallment(() =>
    setEditingPayable(null)
  );

  const editingInstallment = editingPayable?.nextInstallmentId
    ? (payableDetailQuery.data?.installments.find(
        i => i.id === editingPayable.nextInstallmentId
      ) ?? null)
    : null;

  const allItems = query.data?.pages.flatMap(p => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return (
    <AccountListScreen
      title="A Pagar"
      fabColor="#1976d2"
      emptyAllDescription="Não há contas a pagar cadastradas."
      emptyStatusDescription={status =>
        `Nenhuma conta com status "${STATUS_LABELS[status as keyof typeof STATUS_LABELS]}".`
      }
      filterOptions={FILTER_OPTIONS}
      statusFilter={statusFilter}
      onStatusFilterChange={setStatusFilter}
      nextDueMonth={nextDueMonth}
      onNextDueMonthChange={setNextDueMonth}
      monthPickerOpen={monthPickerOpen}
      onMonthPickerOpenChange={setMonthPickerOpen}
      counterpartyFilterLabel="Credor"
      counterpartyFilter={vendorFilter}
      onCounterpartyFilterChange={setVendorFilter}
      counterpartyPickerOpen={vendorPickerOpen}
      onCounterpartyPickerOpenChange={setVendorPickerOpen}
      counterpartyPickerTitle="Filtrar por credor"
      counterpartySearchPlaceholder="Buscar credor..."
      counterpartyItems={vendorsQuery.data?.items ?? []}
      counterpartyLoading={vendorsQuery.isLoading}
      onCounterpartySearchChange={setVendorSearch}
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
        <PayableCard
          item={item}
          onPay={setSelectedPayable}
          onEdit={setEditingPayable}
        />
      )}
      paymentModalVisible={!!selectedPayable}
      paymentModalTitle={`Pagar — ${selectedPayable?.vendorName || 'Sem fornecedor'}`}
      paymentModalDefaultAmount={selectedPayable?.nextDueAmount ?? undefined}
      paymentModalConfirmLabel="Registrar Pagamento"
      paymentModalLoading={payMutation.isPending}
      onPaymentModalClose={() => setSelectedPayable(null)}
      onPaymentModalConfirm={(
        amount,
        method,
        paymentDate,
        adjustInstallmentAmount
      ) => {
        if (!selectedPayable?.nextInstallmentId) return;
        payMutation.mutate({
          payableId: selectedPayable.id,
          installmentId: selectedPayable.nextInstallmentId,
          amount,
          paymentMethod: method,
          paymentDate,
          adjustInstallmentAmount,
        });
      }}
      editSheetVisible={!!editingPayable}
      editingInstallment={editingInstallment}
      editSheetLoadingDetail={payableDetailQuery.isFetching}
      editSheetLoading={updateInstallmentMutation.isPending}
      onEditSheetClose={() => setEditingPayable(null)}
      onEditSheetSubmit={data => {
        if (!editingPayable?.nextInstallmentId) return;
        updateInstallmentMutation.mutate({
          payableId: editingPayable.id,
          installmentId: editingPayable.nextInstallmentId,
          data,
        });
      }}
      onOpenCreateSheet={() => setCreateSheetOpen(true)}
      createSheet={
        <CreatePayableSheet
          visible={createSheetOpen}
          onClose={() => setCreateSheetOpen(false)}
        />
      }
    />
  );
}
