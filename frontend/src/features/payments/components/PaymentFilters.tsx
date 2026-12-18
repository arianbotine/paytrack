import React from 'react';
import {
  Autocomplete,
  TextField,
  Chip,
  Stack,
  Typography,
  Grid,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import PayableIcon from '@mui/icons-material/AccountBalance';
import ReceivableIcon from '@mui/icons-material/RequestQuote';

import { PAYMENT_METHODS } from '../types';
import { CollapsibleFilterPanel } from '../../../shared/components/CollapsibleFilterPanel';

interface Vendor {
  id: string;
  name: string;
}

interface Customer {
  id: string;
  name: string;
}

interface PaymentFiltersProps {
  // Payment Method
  methodFilter: string[];
  onMethodChange: (methods: string[]) => void;

  // Type (payable/receivable)
  typeFilter: string | null;
  onTypeChange: (type: string | null) => void;

  // Vendor
  vendorFilter: string | null;
  onVendorChange: (vendorId: string | null) => void;
  vendors: Vendor[];

  // Customer
  customerFilter: string | null;
  onCustomerChange: (customerId: string | null) => void;
  customers: Customer[];

  // Date Range
  dateFromFilter: string | null;
  onDateFromChange: (date: string | null) => void;
  dateToFilter: string | null;
  onDateToChange: (date: string | null) => void;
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
}) => {
  const activeFiltersCount =
    methodFilter.length +
    (typeFilter ? 1 : 0) +
    (vendorFilter ? 1 : 0) +
    (customerFilter ? 1 : 0) +
    (dateFromFilter ? 1 : 0) +
    (dateToFilter ? 1 : 0);

  const handleMethodToggle = (value: string) => {
    if (value === 'ALL') {
      onMethodChange([]);
    } else {
      const newMethods = methodFilter.includes(value)
        ? methodFilter.filter(m => m !== value)
        : [...methodFilter, value];
      onMethodChange(newMethods);
    }
  };

  const handleClearAll = () => {
    onMethodChange([]);
    onTypeChange(null);
    onVendorChange(null);
    onCustomerChange(null);
    onDateFromChange(null);
    onDateToChange(null);
  };

  const selectedVendor = vendors.find(v => v.id === vendorFilter);
  const selectedCustomer = customers.find(c => c.id === customerFilter);

  return (
    <CollapsibleFilterPanel
      activeFiltersCount={activeFiltersCount}
      onClearAll={handleClearAll}
    >
      <Grid container spacing={3}>
        {/* Type Filter */}
        <Grid item xs={12}>
          <Typography
            variant="subtitle2"
            fontWeight={600}
            color="text.secondary"
            gutterBottom
          >
            Tipo
          </Typography>
          <ToggleButtonGroup
            value={typeFilter}
            exclusive
            onChange={(_e, newType) => onTypeChange(newType)}
            size="small"
            fullWidth
            sx={{
              '& .MuiToggleButton-root': {
                px: { xs: 1, sm: 2 },
                fontSize: { xs: '0.8rem', sm: '0.875rem' },
                minHeight: 40,
                whiteSpace: 'nowrap',
              },
            }}
          >
            <ToggleButton value="">Todos</ToggleButton>
            <ToggleButton value="payable">
              <PayableIcon
                sx={{ mr: 1, display: { xs: 'none', sm: 'inline-flex' } }}
              />
              Pagamentos
            </ToggleButton>
            <ToggleButton value="receivable">
              <ReceivableIcon
                sx={{ mr: 1, display: { xs: 'none', sm: 'inline-flex' } }}
              />
              Recebimentos
            </ToggleButton>
          </ToggleButtonGroup>
        </Grid>

        {/* Payment Method Filter */}
        <Grid item xs={12}>
          <Typography
            variant="subtitle2"
            fontWeight={600}
            color="text.secondary"
            gutterBottom
          >
            Método de Pagamento
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip
              label="Todos"
              onClick={() => handleMethodToggle('ALL')}
              color={methodFilter.length === 0 ? 'primary' : 'default'}
              variant={methodFilter.length === 0 ? 'filled' : 'outlined'}
              sx={{ mb: 1 }}
            />
            {PAYMENT_METHODS.map(method => (
              <Chip
                key={method.value}
                label={method.label}
                onClick={() => handleMethodToggle(method.value)}
                color={
                  methodFilter.includes(method.value) ? 'primary' : 'default'
                }
                variant={
                  methodFilter.includes(method.value) ? 'filled' : 'outlined'
                }
                sx={{ mb: 1 }}
              />
            ))}
          </Stack>
        </Grid>

        {/* Vendor/Customer Filter (conditional based on type) */}
        {typeFilter !== 'receivable' && (
          <Grid item xs={12} md={6}>
            <Autocomplete
              value={selectedVendor || null}
              onChange={(_e, newValue) => onVendorChange(newValue?.id || null)}
              options={vendors}
              getOptionLabel={option => option.name}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderInput={params => (
                <TextField {...params} label="Credor" size="small" />
              )}
              disabled={typeFilter === 'receivable'}
            />
          </Grid>
        )}

        {typeFilter !== 'payable' && (
          <Grid item xs={12} md={6}>
            <Autocomplete
              value={selectedCustomer || null}
              onChange={(_e, newValue) =>
                onCustomerChange(newValue?.id || null)
              }
              options={customers}
              getOptionLabel={option => option.name}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderInput={params => (
                <TextField {...params} label="Devedor" size="small" />
              )}
              disabled={typeFilter === 'payable'}
            />
          </Grid>
        )}

        {/* Date Range Filter */}
        <Grid item xs={12} md={6}>
          <TextField
            label="Data de Pagamento - De"
            type="date"
            value={dateFromFilter || ''}
            onChange={e => onDateFromChange(e.target.value || null)}
            size="small"
            fullWidth
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
        <Grid item xs={12} md={6}>
          <TextField
            label="Data de Pagamento - Até"
            type="date"
            value={dateToFilter || ''}
            onChange={e => onDateToChange(e.target.value || null)}
            size="small"
            fullWidth
            InputLabelProps={{ shrink: true }}
          />
        </Grid>
      </Grid>
    </CollapsibleFilterPanel>
  );
};
