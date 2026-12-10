import React from 'react';
import { AccountFilters } from '../../../shared/components/AccountFilters';
import { statusOptions } from '../types';
import type { Customer, Category, Tag } from '../types';

interface ReceivableFiltersProps {
  statusFilter: string[];
  onStatusChange: (status: string[]) => void;
  customerFilter: string | null;
  onCustomerChange: (customerId: string | null) => void;
  customers: Customer[];
  categoryFilter: string | null;
  onCategoryChange: (categoryId: string | null) => void;
  categories: Category[];
  tagFilters: string[];
  onTagsChange: (tagIds: string[]) => void;
  tags: Tag[];
  showOverdueOnly?: boolean;
  onShowOverdueOnlyChange?: (show: boolean) => void;
  nextDueMonth?: string | null;
  onNextDueMonthChange?: (month: string | null) => void;
  installmentTagFilters?: string[];
  onInstallmentTagsChange?: (tagIds: string[]) => void;
}

export const ReceivableFilters: React.FC<ReceivableFiltersProps> = ({
  customerFilter,
  onCustomerChange,
  customers,
  ...rest
}) => (
  <AccountFilters
    {...rest}
    statusOptions={statusOptions}
    entityLabel="Devedor"
    entityPlaceholder="Selecione um devedor"
    entityFilter={customerFilter}
    onEntityChange={onCustomerChange}
    entities={customers}
  />
);
