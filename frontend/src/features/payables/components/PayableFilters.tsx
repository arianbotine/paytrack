import React from 'react';
import {
  AccountFilters,
  type BaseAccountFiltersProps,
} from '../../../shared/components/AccountFilters';
import { statusOptions } from '../types';
import type { Vendor } from '../types';

interface PayableFiltersProps extends BaseAccountFiltersProps {
  vendorFilter: string | null;
  onVendorChange: (vendorId: string | null) => void;
  vendors: Vendor[];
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
    entityLabel="Fornecedor"
    entityPlaceholder="Selecione um fornecedor"
    entityFilter={vendorFilter}
    onEntityChange={onVendorChange}
    entities={vendors}
  />
);
