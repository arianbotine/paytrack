import React, { useMemo } from 'react';
import { format } from 'date-fns';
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
import {
  useLatestReceivableAccount,
  useLatestReceivableByCategory,
} from '../hooks/useReceivables';
import type { CalendarReminderSubmissionError } from '../../integrations/components/CalendarReminderSection';

export interface InitialAppointmentForReceivable {
  id: string;
  participantId?: string;
  customerId: string;
  startsAt: string;
  endsAt: string;
  notes?: string | null;
}

export interface InitialAppointmentSeriesForReceivable {
  id: string;
  customerId: string;
  plannedOccurrences: number;
  startDate: string;
  startTime: string;
  notes?: string | null;
  preferRecurring?: boolean;
}

interface ReceivableFormDialogProps {
  open: boolean;
  receivable: Receivable | null;
  duplicateFrom?: Receivable | null;
  initialAppointment?: InitialAppointmentForReceivable | null;
  initialAppointmentSeries?: InitialAppointmentSeriesForReceivable | null;
  canCreateCounterparty?: boolean;
  customers: Customer[];
  categories: Category[];
  tags: Tag[];
  isSubmitting: boolean;
  resetSignal?: number;
  calendarReminderError?: CalendarReminderSubmissionError | null;
  onClearCalendarReminderError?: () => void;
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
  initialAppointment = null,
  initialAppointmentSeries = null,
  canCreateCounterparty = true,
  customers,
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
    if (duplicateFrom) {
      return {
        amount: duplicateFrom.amount,
        counterpartyId: duplicateFrom.customer.id,
        categoryId: duplicateFrom.category?.id,
        tagIds: duplicateFrom.tags.map(t => t.tag.id),
        notes: duplicateFrom.notes,
        installmentCount: duplicateFrom.totalInstallments,
      };
    }

    if (initialAppointment) {
      const startDate = new Date(initialAppointment.startsAt);
      const formattedDateTime = format(startDate, "dd/MM/yyyy 'às' HH:mm");
      const baseNote = `Atendimento em ${formattedDateTime}`;
      const combinedNotes = initialAppointment.notes
        ? `${baseNote} — ${initialAppointment.notes}`
        : baseNote;

      return {
        amount: 0,
        firstDueDate: format(startDate, 'yyyy-MM-dd'),
        counterpartyId: initialAppointment.customerId,
        tagIds: [],
        notes: combinedNotes,
        installmentCount: 1,
        lockCounterparty: true,
      };
    }

    if (initialAppointmentSeries) {
      const startDateOnly = initialAppointmentSeries.startDate.slice(0, 10);
      const baseNote = `Série na Agenda (${initialAppointmentSeries.plannedOccurrences} sessões • ${initialAppointmentSeries.startTime})`;
      const combinedNotes = initialAppointmentSeries.notes
        ? `${baseNote} — ${initialAppointmentSeries.notes}`
        : baseNote;

      return {
        amount: 0,
        firstDueDate: startDateOnly,
        counterpartyId: initialAppointmentSeries.customerId,
        tagIds: [],
        notes: combinedNotes,
        installmentCount: 1,
        preferRecurring: Boolean(initialAppointmentSeries.preferRecurring),
        lockCounterparty: true,
      };
    }

    return null;
  }, [duplicateFrom, initialAppointment, initialAppointmentSeries]);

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
        ...(initialAppointment
          ? {
              appointmentId: initialAppointment.id,
              ...(initialAppointment.participantId
                ? { appointmentParticipantId: initialAppointment.participantId }
                : {}),
            }
          : {}),
        ...(initialAppointmentSeries
          ? { appointmentSeriesId: initialAppointmentSeries.id }
          : {}),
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
      calendarReminderError={calendarReminderError}
      onClearCalendarReminderError={onClearCalendarReminderError}
      useLatestAccount={useLatestReceivableAccount}
      useLatestByCategory={useLatestReceivableByCategory}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
};
