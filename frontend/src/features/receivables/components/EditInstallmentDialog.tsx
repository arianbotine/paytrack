import React from 'react';
import type { ReceivableInstallment, Receivable, Tag } from '../types';
import {
  InstallmentEditDialog,
  type EditInstallmentFormData,
} from '../../../shared/components/InstallmentEditDialog';

interface EditInstallmentDialogProps {
  open: boolean;
  installment: ReceivableInstallment | null;
  receivable: Receivable | null;
  tags: Tag[];
  isSubmitting: boolean;
  onSubmit: (data: EditInstallmentFormData) => void;
  onClose: () => void;
}

export const EditInstallmentDialog: React.FC<EditInstallmentDialogProps> = ({
  open,
  installment,
  receivable,
  tags,
  isSubmitting,
  onSubmit,
  onClose,
}) => {
  if (!installment || !receivable) return null;

  const canEditAmountAndDate =
    installment.status === 'PENDING' && (installment.receivedAmount ?? 0) === 0;

  return (
    <InstallmentEditDialog
      open={open}
      installment={installment}
      subtitle={receivable.customer.name}
      canEditAmountAndDate={canEditAmountAndDate}
      lockedAlertMessage="Apenas observações e tags podem ser editadas para parcelas que não estão pendentes ou possuem recebimentos registrados."
      tags={tags}
      isSubmitting={isSubmitting}
      onSubmit={onSubmit}
      onClose={onClose}
    />
  );
};
