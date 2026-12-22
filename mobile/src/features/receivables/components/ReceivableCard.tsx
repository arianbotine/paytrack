import type { ReceivableListItem } from '../../../lib/types';
import { AccountListCard } from '../../../shared/components/AccountListCard';

interface ReceivableCardProps {
  item: ReceivableListItem;
  onReceive: (item: ReceivableListItem) => void;
  onEdit?: (item: ReceivableListItem) => void;
}

export function ReceivableCard({
  item,
  onReceive,
  onEdit,
}: ReceivableCardProps) {
  const isPaid = item.status === 'PAID';

  return (
    <AccountListCard
      variant="receivable"
      counterpartyName={item.customerName || 'Sem cliente'}
      categoryName={item.categoryName}
      tags={item.tags}
      status={item.status}
      amount={item.amount}
      nextDueAmount={item.nextDueAmount}
      nextDueDate={item.nextDueDate}
      nextDueCurrencyVariant="income"
      settledInstallments={item.receivedInstallments}
      installmentsCount={item.installmentsCount}
      hasActions={!isPaid && Boolean(item.nextInstallmentId)}
      progressBarClassName="bg-success-500"
      primaryActionLabel="Receber"
      primaryActionIcon="cash-plus"
      primaryActionIconColor="#16a34a"
      primaryActionTextClassName="text-success-700"
      primaryActionActiveBgClassName="active:bg-success-50"
      onPrimaryAction={() => onReceive(item)}
      onEdit={onEdit ? () => onEdit(item) : undefined}
    />
  );
}
