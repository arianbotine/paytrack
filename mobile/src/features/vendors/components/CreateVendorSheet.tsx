import React from 'react';
import { CreateEntitySheet } from '@shared/components/CreateEntitySheet';
import { useCreateVendor } from '../use-vendors';
import type { Vendor } from '@lib/types';

interface CreateVendorSheetProps {
  visible: boolean;
  initialName?: string;
  onCreated: (vendor: Vendor) => void;
  onClose: () => void;
}

export function CreateVendorSheet({
  visible,
  initialName = '',
  onCreated,
  onClose,
}: CreateVendorSheetProps) {
  const { mutate, isPending } = useCreateVendor();

  return (
    <CreateEntitySheet
      visible={visible}
      initialName={initialName}
      title="Novo Credor"
      namePlaceholder="Nome do credor"
      submitLabel="Salvar Credor"
      errorMessage="Não foi possível criar o credor. Tente novamente."
      isPending={isPending}
      mutate={mutate}
      onCreated={onCreated}
      onClose={onClose}
    />
  );
}
