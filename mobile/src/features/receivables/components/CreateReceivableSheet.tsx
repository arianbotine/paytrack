import React, { useState, useMemo } from 'react';
import { CreateAccountSheet } from '@shared/components/CreateAccountSheet';
import { CreateCustomerSheet } from '../../customers/components/CreateCustomerSheet';
import { useCustomers } from '../../customers/use-customers';
import { useCreateReceivable } from '../use-create-receivable';

interface CreateReceivableSheetProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CreateReceivableSheet({
  visible,
  onClose,
  onSuccess,
}: CreateReceivableSheetProps) {
  const [customerSearch, setCustomerSearch] = useState('');
  const { data: customersData, isLoading: customersLoading } =
    useCustomers(customerSearch);
  const { mutate, isPending } = useCreateReceivable();

  const customerItems = useMemo(
    () => (customersData?.items ?? []).map(c => ({ id: c.id, name: c.name })),
    [customersData]
  );

  return (
    <CreateAccountSheet
      mode="receivable"
      visible={visible}
      onClose={onClose}
      onSuccess={onSuccess}
      counterpartyItems={customerItems}
      counterpartyLoading={customersLoading}
      onCounterpartySearchChange={setCustomerSearch}
      renderCreateCounterpartySheet={({
        visible: sheetVisible,
        initialName,
        onCreated,
        onClose: closeSheet,
      }) => (
        <CreateCustomerSheet
          visible={sheetVisible}
          initialName={initialName}
          onCreated={onCreated}
          onClose={closeSheet}
        />
      )}
      isPending={isPending}
      onSubmitAccount={(payload, callbacks) => {
        mutate(
          {
            customerId: payload.counterpartyId,
            amount: payload.amount,
            firstDueDate: payload.firstDueDate,
            installmentCount: payload.installmentCount,
            categoryId: payload.categoryId,
            notes: payload.notes,
            tagIds: payload.tagIds,
          },
          callbacks
        );
      }}
    />
  );
}
