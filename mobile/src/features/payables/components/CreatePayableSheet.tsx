import React, { useState, useMemo } from 'react';
import { CreateAccountSheet } from '@shared/components/CreateAccountSheet';
import { CreateVendorSheet } from '../../vendors/components/CreateVendorSheet';
import { useVendors } from '../../vendors/use-vendors';
import { useCreatePayable } from '../use-create-payable';

interface CreatePayableSheetProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function CreatePayableSheet({
  visible,
  onClose,
  onSuccess,
}: CreatePayableSheetProps) {
  const [vendorSearch, setVendorSearch] = useState('');
  const { data: vendorsData, isLoading: vendorsLoading } =
    useVendors(vendorSearch);
  const { mutate, isPending } = useCreatePayable();

  const vendorItems = useMemo(
    () => (vendorsData?.items ?? []).map(v => ({ id: v.id, name: v.name })),
    [vendorsData]
  );

  return (
    <CreateAccountSheet
      mode="payable"
      visible={visible}
      onClose={onClose}
      onSuccess={onSuccess}
      counterpartyItems={vendorItems}
      counterpartyLoading={vendorsLoading}
      onCounterpartySearchChange={setVendorSearch}
      renderCreateCounterpartySheet={({
        visible: sheetVisible,
        initialName,
        onCreated,
        onClose: closeSheet,
      }) => (
        <CreateVendorSheet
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
            vendorId: payload.counterpartyId,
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
