import React, { useMemo } from 'react';
import type {
  Receivable,
  ReceivableFormData,
  Customer,
  Category,
  Tag,
} from '../types';
import {
  AccountFormDialog,
  type AccountFormPayload,
  type EditableAccountData,
} from '../../../shared/components/AccountFormDialog';
import {
  useLatestReceivableAccount,
  useLatestReceivableByCategory,
} from '../hooks/useReceivables';

interface ReceivableFormDialogProps {
  open: boolean;
  receivable: Receivable | null;
  customers: Customer[];
  categories: Category[];
  tags: Tag[];
  isSubmitting: boolean;
  onSubmit: (data: ReceivableFormData) => void;
  onClose: () => void;
}

export const ReceivableFormDialog: React.FC<ReceivableFormDialogProps> = ({
  open,
  receivable,
  customers,
  categories,
  tags,
  isSubmitting,
  onSubmit,
  onClose,
}) => {
  const account = useMemo<EditableAccountData | null>(() => {
    if (!receivable) return null;
    return {
      amount: receivable.amount,
      settledAmount: receivable.receivedAmount,
      status: receivable.status,
      totalInstallments: receivable.totalInstallments,
      nextUnpaidDueDate: receivable.nextUnpaidDueDate,
      counterpartyId: receivable.customer.id,
      categoryId: receivable.category?.id,
      tagIds: receivable.tags.map(t => t.tag.id),
      notes: receivable.notes,
    };
  }, [receivable]);

  const handleSubmit = (data: AccountFormPayload, isEditing: boolean) => {
    const { counterpartyId, ...rest } = data;
    if (isEditing) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { installmentCount, firstDueDate, dueDates, ...editData } = rest;
      onSubmit({
        ...editData,
        customerId: counterpartyId,
      } as unknown as ReceivableFormData);
      return;
    }

    onSubmit({
      ...rest,
      customerId: counterpartyId,
    } as ReceivableFormData);
  };

  return (
    <AccountFormDialog
      mode="receivable"
      open={open}
      account={account}
      counterparties={customers}
      categories={categories}
      tags={tags}
      isSubmitting={isSubmitting}
      useLatestAccount={useLatestReceivableAccount}
      useLatestByCategory={useLatestReceivableByCategory}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
};
