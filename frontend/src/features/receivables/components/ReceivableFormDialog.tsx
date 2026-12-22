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
  type AccountFormSubmitOptions,
  type DuplicateAccountData,
  type EditableAccountData,
} from '../../../shared/components/AccountFormDialog';
import { advanceDateByOneMonth } from '../../../shared/utils/dateShift';
import { getTodayLocalInput } from '../../../shared/utils/dateUtils';
import {
  useLatestReceivableAccount,
  useLatestReceivableByCategory,
} from '../hooks/useReceivables';

interface ReceivableFormDialogProps {
  open: boolean;
  receivable: Receivable | null;
  duplicateFrom?: Receivable | null;
  canCreateCounterparty?: boolean;
  customers: Customer[];
  categories: Category[];
  tags: Tag[];
  isSubmitting: boolean;
  resetSignal?: number;
  onSubmit: (
    data: ReceivableFormData,
    options?: AccountFormSubmitOptions
  ) => void;
  onClose: () => void;
}

export const ReceivableFormDialog: React.FC<ReceivableFormDialogProps> = ({
  open,
  receivable,
  duplicateFrom = null,
  canCreateCounterparty = true,
  customers,
  categories,
  tags,
  isSubmitting,
  resetSignal = 0,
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

  const initialDuplicateData = useMemo<DuplicateAccountData | null>(() => {
    if (!duplicateFrom) return null;
    const baseDueDate =
      duplicateFrom.installments?.[0]?.dueDate ??
      duplicateFrom.nextUnpaidDueDate ??
      getTodayLocalInput();
    return {
      amount: duplicateFrom.amount,
      firstDueDate: advanceDateByOneMonth(baseDueDate),
      counterpartyId: duplicateFrom.customer.id,
      categoryId: duplicateFrom.category?.id,
      tagIds: duplicateFrom.tags.map(t => t.tag.id),
      notes: duplicateFrom.notes,
      installmentCount: duplicateFrom.totalInstallments,
    };
  }, [duplicateFrom]);

  const handleSubmit = (
    data: AccountFormPayload,
    isEditing: boolean,
    options?: AccountFormSubmitOptions
  ) => {
    const { counterpartyId, ...rest } = data;
    if (isEditing) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { installmentCount, firstDueDate, dueDates, ...editData } = rest;
      onSubmit(
        {
          ...editData,
          customerId: counterpartyId,
        } as unknown as ReceivableFormData,
        options
      );
      return;
    }

    onSubmit(
      {
        ...rest,
        customerId: counterpartyId,
      } as ReceivableFormData,
      options
    );
  };

  return (
    <AccountFormDialog
      mode="receivable"
      open={open}
      account={account}
      initialDuplicateData={initialDuplicateData}
      canCreateCounterparty={canCreateCounterparty}
      counterparties={customers}
      categories={categories}
      tags={tags}
      isSubmitting={isSubmitting}
      resetSignal={resetSignal}
      useLatestAccount={useLatestReceivableAccount}
      useLatestByCategory={useLatestReceivableByCategory}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
};
