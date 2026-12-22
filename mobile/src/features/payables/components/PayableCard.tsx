import { router } from 'expo-router';
import type { PayableListItem } from '../../../lib/types';
import { AccountListCard } from '../../../shared/components/AccountListCard';

interface PayableCardProps {
  item: PayableListItem;
  onPay: (item: PayableListItem) => void;
  onEdit?: (item: PayableListItem) => void;
}

export function PayableCard({ item, onPay, onEdit }: PayableCardProps) {
  const isPaid = item.status === 'PAID';

  return (
    <AccountListCard
      variant="payable"
      counterpartyName={item.vendorName || 'Sem fornecedor'}
      categoryName={item.categoryName}
      tags={item.tags}
      status={item.status}
      amount={item.amount}
      nextDueAmount={item.nextDueAmount}
      nextDueDate={item.nextDueDate}
      nextDueCurrencyVariant={
        item.status === 'PENDING' ? 'expense' : 'default'
      }
      settledInstallments={item.paidInstallments}
      installmentsCount={item.installmentsCount}
      hasActions={!isPaid && Boolean(item.nextInstallmentId)}
      progressBarClassName="bg-primary-400"
      primaryActionLabel="Pagar"
      primaryActionIcon="cash-fast"
      primaryActionIconColor="#dc2626"
      primaryActionTextClassName="text-danger-600"
      primaryActionActiveBgClassName="active:bg-danger-50"
      onPressCard={() => router.push(`/payables/${item.id}`)}
      onPrimaryAction={() => onPay(item)}
      onEdit={onEdit ? () => onEdit(item) : undefined}
    />
  );
}
