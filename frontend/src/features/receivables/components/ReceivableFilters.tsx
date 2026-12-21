import React from 'react';
import {
  AccountFilters,
  type BaseAccountFiltersProps,
} from '../../../shared/components/AccountFilters';
import { statusOptions } from '../types';
import type { Customer } from '../types';

interface ReceivableFiltersProps extends BaseAccountFiltersProps {
  customerFilter: string | null;
  onCustomerChange: (customerId: string | null) => void;
  customers: Customer[];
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
    entityLabel="Cliente"
    entityPlaceholder="Selecione um cliente"
    entityFilter={customerFilter}
    onEntityChange={onCustomerChange}
    entities={customers}
  />
);
