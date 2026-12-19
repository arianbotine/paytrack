import React from 'react';
import {
  Grid,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import PayableIcon from '@mui/icons-material/AccountBalance';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import { format, isValid, parse } from 'date-fns';
import { PAYMENT_METHODS } from '../types';
import {
  FilterChipGroup,
  FilterDateRangeField,
  FilterEntityField,
  FilterPanel,
  type ActiveFilterChip,
} from '../../../shared/components/filters';

export type PaymentTypeFilter = 'ALL' | 'payable' | 'receivable';

interface Vendor {
  id: string;
  name: string;
}

interface Customer {
  id: string;
  name: string;
}

interface PaymentFiltersProps {
  methodFilter: string[];
  onMethodChange: (methods: string[]) => void;

  typeFilter: PaymentTypeFilter;
  onTypeChange: (type: PaymentTypeFilter) => void;

  vendorFilter: string | null;
  onVendorChange: (vendorId: string | null) => void;
  vendors: Vendor[];

  customerFilter: string | null;
  onCustomerChange: (customerId: string | null) => void;
  customers: Customer[];

  dateFromFilter: string | null;
  onDateFromChange: (date: string | null) => void;
  dateToFilter: string | null;
  onDateToChange: (date: string | null) => void;

  onClearAll?: () => void;
}

function formatDateBr(value: string): string {
  const parsed = parse(value, 'yyyy-MM-dd', new Date());
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : value;
}

export const PaymentFilters: React.FC<PaymentFiltersProps> = ({
  methodFilter,
  onMethodChange,
  typeFilter,
  onTypeChange,
  vendorFilter,
  onVendorChange,
  vendors,
  customerFilter,
  onCustomerChange,
  customers,
  dateFromFilter,
  onDateFromChange,
  dateToFilter,
  onDateToChange,
  onClearAll,
}) => {
  const normalizedType: PaymentTypeFilter =
    typeFilter === 'payable' || typeFilter === 'receivable'
      ? typeFilter
      : 'ALL';

  const activeFiltersCount =
    methodFilter.length +
    (normalizedType !== 'ALL' ? 1 : 0) +
    (vendorFilter ? 1 : 0) +
    (customerFilter ? 1 : 0) +
    (dateFromFilter ? 1 : 0) +
    (dateToFilter ? 1 : 0);

  const handleClearAll = () => {
    if (onClearAll) {
      onClearAll();
      return;
    }
    onMethodChange([]);
    onTypeChange('ALL');
    onVendorChange(null);
    onCustomerChange(null);
    onDateFromChange(null);
    onDateToChange(null);
  };

  const selectedVendor = vendors.find(vendor => vendor.id === vendorFilter);
  const selectedCustomer = customers.find(
    customer => customer.id === customerFilter
  );

  const activeChips: ActiveFilterChip[] = [];

  if (normalizedType !== 'ALL') {
    activeChips.push({
      id: `type-${normalizedType}`,
      label: `Tipo: ${normalizedType === 'payable' ? 'Pagamentos' : 'Recebimentos'}`,
      color: 'primary',
      onDelete: () => onTypeChange('ALL'),
    });
  }

  for (const method of methodFilter) {
    const methodOption = PAYMENT_METHODS.find(item => item.value === method);
    activeChips.push({
      id: `method-${method}`,
      label: methodOption?.label ?? method,
      color: 'primary',
      onDelete: () => onMethodChange(methodFilter.filter(m => m !== method)),
    });
  }

  if (vendorFilter) {
    activeChips.push({
      id: `vendor-${vendorFilter}`,
      label: `Credor: ${selectedVendor?.name ?? vendorFilter}`,
      color: 'primary',
      onDelete: () => onVendorChange(null),
    });
  }

  if (customerFilter) {
    activeChips.push({
      id: `customer-${customerFilter}`,
      label: `Devedor: ${selectedCustomer?.name ?? customerFilter}`,
      color: 'primary',
      onDelete: () => onCustomerChange(null),
    });
  }

  if (dateFromFilter) {
    activeChips.push({
      id: 'dateFrom',
      label: `A partir de: ${formatDateBr(dateFromFilter)}`,
      color: 'primary',
      icon: <CalendarMonthIcon fontSize="small" />,
      onDelete: () => onDateFromChange(null),
    });
  }

  if (dateToFilter) {
    activeChips.push({
      id: 'dateTo',
      label: `Até: ${formatDateBr(dateToFilter)}`,
      color: 'primary',
      icon: <CalendarMonthIcon fontSize="small" />,
      onDelete: () => onDateToChange(null),
    });
  }

  return (
    <FilterPanel
      mode="instant"
      activeFiltersCount={activeFiltersCount}
      activeChips={activeChips}
      onClearAll={handleClearAll}
    >
      <Grid container spacing={2.5}>
        <Grid item xs={12}>
          <Typography
            variant="caption"
            fontWeight={600}
            color="text.secondary"
            sx={{ mb: 1, display: 'block' }}
          >
            Tipo
          </Typography>
          <ToggleButtonGroup
            value={normalizedType}
            exclusive
            aria-label="Tipo de pagamento"
            onChange={(_e, newType: PaymentTypeFilter | null) =>
              onTypeChange(newType ?? 'ALL')
            }
            size="small"
            fullWidth
            sx={{
              '& .MuiToggleButton-root': {
                px: { xs: 1, sm: 2 },
                fontSize: { xs: '0.8rem', sm: '0.875rem' },
                minHeight: 38,
                whiteSpace: 'nowrap',
                textTransform: 'none',
              },
            }}
          >
            <ToggleButton value="ALL">Todos</ToggleButton>
            <ToggleButton value="payable">
              <PayableIcon
                fontSize="small"
                sx={{ mr: 1, display: { xs: 'none', sm: 'inline-flex' } }}
              />
              Pagamentos
            </ToggleButton>
            <ToggleButton value="receivable">
              <ReceivableIcon
                fontSize="small"
                sx={{ mr: 1, display: { xs: 'none', sm: 'inline-flex' } }}
              />
              Recebimentos
            </ToggleButton>
          </ToggleButtonGroup>
        </Grid>

        <Grid item xs={12}>
          <FilterChipGroup
            label="Método de Pagamento"
            options={PAYMENT_METHODS}
            selectedValues={methodFilter}
            onChange={onMethodChange}
            allOptionLabel="Todos"
          />
        </Grid>

        {normalizedType !== 'receivable' && (
          <Grid item xs={12} md={6}>
            <FilterEntityField
              label="Credor"
              placeholder="Selecione um credor"
              options={vendors}
              value={vendorFilter}
              onChange={onVendorChange}
              noOptionsText="Nenhum credor encontrado"
            />
          </Grid>
        )}

        {normalizedType !== 'payable' && (
          <Grid item xs={12} md={6}>
            <FilterEntityField
              label="Devedor"
              placeholder="Selecione um devedor"
              options={customers}
              value={customerFilter}
              onChange={onCustomerChange}
              noOptionsText="Nenhum devedor encontrado"
            />
          </Grid>
        )}

        <Grid item xs={12}>
          <FilterDateRangeField
            startDate={dateFromFilter}
            endDate={dateToFilter}
            onStartDateChange={onDateFromChange}
            onEndDateChange={onDateToChange}
            startLabel="Data de Pagamento - De"
            endLabel="Data de Pagamento - Até"
          />
        </Grid>
      </Grid>
    </FilterPanel>
  );
};
