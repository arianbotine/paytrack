import React, { useMemo } from 'react';
import type { Payable, PayableFormData, Vendor, Category, Tag } from '../types';
import {
  AccountFormDialog,
  type AccountFormPayload,
  type EditableAccountData,
} from '../../../shared/components/AccountFormDialog';
import {
  useLatestPayableAccount,
  useLatestPayableByCategory,
} from '../hooks/usePayables';

interface PayableFormDialogProps {
  open: boolean;
  payable: Payable | null;
  vendors: Vendor[];
  categories: Category[];
  tags: Tag[];
  isSubmitting: boolean;
  onSubmit: (data: PayableFormData) => void;
  onClose: () => void;
}

export const PayableFormDialog: React.FC<PayableFormDialogProps> = ({
  open,
  payable,
  vendors,
  categories,
  tags,
  isSubmitting,
  onSubmit,
  onClose,
}) => {
  const account = useMemo<EditableAccountData | null>(() => {
    if (!payable) return null;
    return {
      amount: payable.amount,
      settledAmount: payable.paidAmount,
      status: payable.status,
      totalInstallments: payable.totalInstallments,
      nextUnpaidDueDate: payable.nextUnpaidDueDate,
      counterpartyId: payable.vendor.id,
      categoryId: payable.category?.id,
      tagIds: payable.tags.map(t => t.tag.id),
      notes: payable.notes,
    };
  }, [payable]);

  const handleSubmit = (data: AccountFormPayload, isEditing: boolean) => {
    const { counterpartyId, ...rest } = data;
    if (isEditing) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { installmentCount, firstDueDate, dueDates, ...editData } = rest;
      onSubmit({
        ...editData,
        vendorId: counterpartyId,
      } as unknown as PayableFormData);
      return;
    }

    onSubmit({
      ...rest,
      vendorId: counterpartyId,
    } as PayableFormData);
  };

  return (
    <AccountFormDialog
      mode="payable"
      open={open}
      account={account}
      counterparties={vendors}
      categories={categories}
      tags={tags}
      isSubmitting={isSubmitting}
      useLatestAccount={useLatestPayableAccount}
      useLatestByCategory={useLatestPayableByCategory}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
};
