import React from 'react';
import { CreateEntitySheet } from '@shared/components/CreateEntitySheet';
import { useCreateCustomer } from '../use-customers';
import type { Customer } from '@lib/types';

interface CreateCustomerSheetProps {
  visible: boolean;
  initialName?: string;
  onCreated: (customer: Customer) => void;
  onClose: () => void;
}

export function CreateCustomerSheet({
  visible,
  initialName = '',
  onCreated,
  onClose,
}: CreateCustomerSheetProps) {
  const { mutate, isPending } = useCreateCustomer();

  return (
    <CreateEntitySheet
      visible={visible}
      initialName={initialName}
      title="Novo Devedor"
      namePlaceholder="Nome do devedor"
      submitLabel="Salvar Devedor"
      errorMessage="Não foi possível criar o devedor. Tente novamente."
      isPending={isPending}
      mutate={mutate}
      onCreated={onCreated}
      onClose={onClose}
    />
  );
}
