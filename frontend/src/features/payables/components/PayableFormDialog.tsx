import React, { useMemo } from 'react';
import type { Payable, PayableFormData, Vendor, Category, Tag } from '../types';
import {
  AccountFormDialog,
  type AccountFormPayload,
  type AccountFormSubmitOptions,
  type DuplicateAccountData,
  type EditableAccountData,
} from '../../../shared/components/AccountFormDialog';
import {
  useLatestPayableAccount,
  useLatestPayableByCategory,
} from '../hooks/usePayables';
import type { CalendarReminderSubmissionError } from '../../integrations/components/CalendarReminderSection';

interface PayableFormDialogProps {
  open: boolean;
  payable: Payable | null;
  duplicateFrom?: Payable | null;
  canCreateCounterparty?: boolean;
  vendors: Vendor[];
  categories: Category[];
  tags: Tag[];
  isSubmitting: boolean;
  resetSignal?: number;
  calendarReminderError?: CalendarReminderSubmissionError | null;
  onClearCalendarReminderError?: () => void;
  onSubmit: (data: PayableFormData, options?: AccountFormSubmitOptions) => void;
  onClose: () => void;
}

export const PayableFormDialog: React.FC<PayableFormDialogProps> = ({
  open,
  payable,
  duplicateFrom = null,
  canCreateCounterparty = true,
  vendors,
  categories,
  tags,
  isSubmitting,
  resetSignal = 0,
  calendarReminderError = null,
  onClearCalendarReminderError,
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

  const initialDuplicateData = useMemo<DuplicateAccountData | null>(() => {
    if (!duplicateFrom) return null;
    return {
      amount: duplicateFrom.amount,
      counterpartyId: duplicateFrom.vendor.id,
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
          vendorId: counterpartyId,
        } as unknown as PayableFormData,
        options
      );
      return;
    }

    onSubmit(
      {
        ...rest,
        vendorId: counterpartyId,
      } as PayableFormData,
      options
    );
  };

  return (
    <AccountFormDialog
      mode="payable"
      open={open}
      account={account}
      initialDuplicateData={initialDuplicateData}
      canCreateCounterparty={canCreateCounterparty}
      counterparties={vendors}
      categories={categories}
      tags={tags}
      isSubmitting={isSubmitting}
      resetSignal={resetSignal}
      calendarReminderError={calendarReminderError}
      onClearCalendarReminderError={onClearCalendarReminderError}
      useLatestAccount={useLatestPayableAccount}
      useLatestByCategory={useLatestPayableByCategory}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
};
