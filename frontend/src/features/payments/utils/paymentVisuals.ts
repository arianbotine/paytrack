import React from 'react';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import type { Payment, PaymentAllocation } from '../types';

export type PaymentVisualKind =
  'payable' | 'receivable' | 'mixed' | 'unallocated';

export const PAYMENT_VISUAL_CONFIG: Record<
  PaymentVisualKind,
  {
    label: string;
    color: 'error' | 'success' | 'default';
    textColor: string;
    icon: React.ReactElement;
  }
> = {
  payable: {
    label: 'Pagamento',
    color: 'error',
    textColor: 'error.main',
    icon: React.createElement(ArrowUpwardIcon),
  },
  receivable: {
    label: 'Recebimento',
    color: 'success',
    textColor: 'success.main',
    icon: React.createElement(ArrowDownwardIcon),
  },
  mixed: {
    label: 'Misto',
    color: 'default',
    textColor: 'text.primary',
    icon: React.createElement(SwapHorizIcon),
  },
  unallocated: {
    label: 'Sem alocação',
    color: 'default',
    textColor: 'text.secondary',
    icon: React.createElement(HelpOutlineIcon),
  },
};

export function resolvePaymentVisualKind(payment: Payment): PaymentVisualKind {
  if (!payment.allocations || payment.allocations.length === 0) {
    return 'unallocated';
  }

  let hasPayable = false;
  let hasReceivable = false;

  for (const alloc of payment.allocations) {
    if (alloc.payableInstallment) hasPayable = true;
    if (alloc.receivableInstallment) hasReceivable = true;
  }

  if (hasPayable && hasReceivable) return 'mixed';
  if (hasPayable) return 'payable';
  if (hasReceivable) return 'receivable';
  return 'unallocated';
}

export function getAllocationCounterpartName(
  allocation: PaymentAllocation | undefined
): string {
  if (!allocation) return 'Sem alocação';
  if (allocation.payableInstallment) {
    return (
      allocation.payableInstallment.payable?.vendor?.name || 'Sem identificação'
    );
  }
  if (allocation.receivableInstallment) {
    return (
      allocation.receivableInstallment.receivable?.customer?.name ||
      'Sem identificação'
    );
  }
  return 'Sem identificação';
}

export function getAllocationInstallmentLabel(
  allocation: PaymentAllocation | undefined
): string | null {
  if (allocation?.payableInstallment) {
    const inst = allocation.payableInstallment;
    return `${inst.installmentNumber}/${inst.totalInstallments || 1}`;
  }
  if (allocation?.receivableInstallment) {
    const inst = allocation.receivableInstallment;
    return `${inst.installmentNumber}/${inst.totalInstallments || 1}`;
  }
  return null;
}

/**
 * Monta o deep-link para `/payables` ou `/receivables` compatível com o foco
 * contextual via URL (`vendorId`/`customerId`, `accountId` e `installmentId`).
 */
export function buildAccountDeepLink(
  allocation: PaymentAllocation | undefined
): string | null {
  if (allocation?.payableInstallment) {
    const inst = allocation.payableInstallment;
    const params = new URLSearchParams();
    if (inst.payable.vendor.id) {
      params.set('vendorId', inst.payable.vendor.id);
    }
    params.set('accountId', inst.payable.id);
    params.set('installmentId', inst.id);
    return `/payables?${params.toString()}`;
  }

  if (allocation?.receivableInstallment) {
    const inst = allocation.receivableInstallment;
    const params = new URLSearchParams();
    if (inst.receivable.customer.id) {
      params.set('customerId', inst.receivable.customer.id);
    }
    params.set('accountId', inst.receivable.id);
    params.set('installmentId', inst.id);
    return `/receivables?${params.toString()}`;
  }

  return null;
}
