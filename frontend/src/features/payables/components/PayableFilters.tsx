import React from 'react';
import { AccountFilters } from '../../../shared/components/AccountFilters';
import { statusOptions } from '../types';
import type { Vendor, Category, Tag } from '../types';

interface PayableFiltersProps {
  statusFilter: string[];
  onStatusChange: (status: string[]) => void;
  vendorFilter: string | null;
  onVendorChange: (vendorId: string | null) => void;
  vendors: Vendor[];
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

export const PayableFilters: React.FC<PayableFiltersProps> = ({
  vendorFilter,
  onVendorChange,
  vendors,
  ...rest
}) => (
  <AccountFilters
    {...rest}
    statusOptions={statusOptions}
    entityLabel="Credor"
    entityPlaceholder="Selecione um credor"
    entityFilter={vendorFilter}
    onEntityChange={onVendorChange}
    entities={vendors}
  />
);
