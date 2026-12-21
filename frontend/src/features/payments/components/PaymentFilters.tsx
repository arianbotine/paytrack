import React, { useEffect, useState } from 'react';
import {
  Autocomplete,
  Box,
  Checkbox,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ClearIcon from '@mui/icons-material/Clear';
import SearchIcon from '@mui/icons-material/Search';
import {
  endOfMonth,
  format,
  isValid,
  parse,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns';
import {
  PAYMENT_METHODS,
  type PaymentSortBy,
  type PaymentSortOrder,
} from '../types';
import { PAYMENT_VISUAL_CONFIG } from '../utils/paymentVisuals';
import {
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
  searchFilter: string;
  onSearchChange: (value: string) => void;

  sortBy: PaymentSortBy;
  sortOrder: PaymentSortOrder;
  onSortChange: (sortBy: PaymentSortBy, sortOrder: PaymentSortOrder) => void;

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
  onDateRangeChange?: (dateFrom: string | null, dateTo: string | null) => void;

  onClearAll?: () => void;
}

const SORT_OPTIONS: Array<{
  value: string;
  label: string;
  sortBy: PaymentSortBy;
  sortOrder: PaymentSortOrder;
}> = [
  {
    value: 'paymentDate:desc',
    label: 'Data de pagamento (mais recente)',
    sortBy: 'paymentDate',
    sortOrder: 'desc',
  },
  {
    value: 'paymentDate:asc',
    label: 'Data de pagamento (mais antiga)',
    sortBy: 'paymentDate',
    sortOrder: 'asc',
  },
  {
    value: 'createdAt:desc',
    label: 'Lançados recentemente',
    sortBy: 'createdAt',
    sortOrder: 'desc',
  },
  {
    value: 'amount:desc',
    label: 'Maior valor',
    sortBy: 'amount',
    sortOrder: 'desc',
  },
  {
    value: 'amount:asc',
    label: 'Menor valor',
    sortBy: 'amount',
    sortOrder: 'asc',
  },
];

interface PeriodPreset {
  id: string;
  label: string;
  getRange: () => { from: string | null; to: string | null };
}

function buildLocalPeriodPresets(): PeriodPreset[] {
  return [
    {
      id: 'today',
      label: 'Hoje',
      getRange: () => {
        const today = format(new Date(), 'yyyy-MM-dd');
        return { from: today, to: today };
      },
    },
    {
      id: 'last7',
      label: '7 dias',
      getRange: () => {
        const now = new Date();
        return {
          from: format(subDays(now, 6), 'yyyy-MM-dd'),
          to: format(now, 'yyyy-MM-dd'),
        };
      },
    },
    {
      id: 'thisMonth',
      label: 'Este mês',
      getRange: () => {
        const now = new Date();
        return {
          from: format(startOfMonth(now), 'yyyy-MM-dd'),
          to: format(endOfMonth(now), 'yyyy-MM-dd'),
        };
      },
    },
    {
      id: 'lastMonth',
      label: 'Mês passado',
      getRange: () => {
        const prev = subMonths(new Date(), 1);
        return {
          from: format(startOfMonth(prev), 'yyyy-MM-dd'),
          to: format(endOfMonth(prev), 'yyyy-MM-dd'),
        };
      },
    },
    {
      id: 'all',
      label: 'Todo o período',
      getRange: () => ({ from: null, to: null }),
    },
  ];
}

function formatDateBr(value: string): string {
  const parsed = parse(value, 'yyyy-MM-dd', new Date());
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : value;
}

export const PaymentFilters: React.FC<PaymentFiltersProps> = ({
  searchFilter,
  onSearchChange,
  sortBy,
  sortOrder,
  onSortChange,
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
  onDateRangeChange,
  onClearAll,
}) => {
  const [searchDraft, setSearchDraft] = useState(searchFilter);

  useEffect(() => {
    setSearchDraft(searchFilter);
  }, [searchFilter]);

  useEffect(() => {
    const trimmedDraft = searchDraft.trim();
    if (trimmedDraft === searchFilter.trim()) {
      return;
    }
    const timer = globalThis.setTimeout(() => {
      onSearchChange(trimmedDraft);
    }, 300);
    return () => globalThis.clearTimeout(timer);
  }, [searchDraft, searchFilter, onSearchChange]);

  const normalizedType: PaymentTypeFilter =
    typeFilter === 'payable' || typeFilter === 'receivable'
      ? typeFilter
      : 'ALL';

  const currentSortValue = `${sortBy}:${sortOrder}`;
  const isDefaultSort = sortBy === 'paymentDate' && sortOrder === 'desc';

  const activeFiltersCount =
    (searchFilter.trim() ? 1 : 0) +
    methodFilter.length +
    (normalizedType !== 'ALL' ? 1 : 0) +
    (vendorFilter ? 1 : 0) +
    (customerFilter ? 1 : 0) +
    (dateFromFilter ? 1 : 0) +
    (dateToFilter ? 1 : 0) +
    (isDefaultSort ? 0 : 1);

  const periodPresets = buildLocalPeriodPresets();

  const applyPeriodRange = (from: string | null, to: string | null) => {
    if (onDateRangeChange) {
      onDateRangeChange(from, to);
      return;
    }
    onDateFromChange(from);
    onDateToChange(to);
  };

  const handleClearAll = () => {
    setSearchDraft('');
    if (onClearAll) {
      onClearAll();
      return;
    }
    onSearchChange('');
    onSortChange('paymentDate', 'desc');
    onMethodChange([]);
    onTypeChange('ALL');
    onVendorChange(null);
    onCustomerChange(null);
    applyPeriodRange(null, null);
  };

  const selectedVendor = vendors.find(vendor => vendor.id === vendorFilter);
  const selectedCustomer = customers.find(
    customer => customer.id === customerFilter
  );
  const selectedMethodOptions = PAYMENT_METHODS.filter(item =>
    methodFilter.includes(item.value)
  );

  const activeChips: ActiveFilterChip[] = [];

  if (searchFilter.trim()) {
    activeChips.push({
      id: 'search',
      label: `Busca: "${searchFilter.trim()}"`,
      color: 'primary',
      onDelete: () => {
        setSearchDraft('');
        onSearchChange('');
      },
    });
  }

  if (normalizedType !== 'ALL') {
    activeChips.push({
      id: `type-${normalizedType}`,
      label: `Tipo: ${normalizedType === 'payable' ? 'Pagamentos' : 'Recebimentos'}`,
      color: 'primary',
      onDelete: () => onTypeChange('ALL'),
    });
  }

  if (!isDefaultSort) {
    const sortOption = SORT_OPTIONS.find(opt => opt.value === currentSortValue);
    activeChips.push({
      id: 'sort',
      label: `Ordem: ${sortOption?.label ?? currentSortValue}`,
      color: 'secondary',
      onDelete: () => onSortChange('paymentDate', 'desc'),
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
      label: `Fornecedor: ${selectedVendor?.name ?? vendorFilter}`,
      color: 'primary',
      onDelete: () => onVendorChange(null),
    });
  }

  if (customerFilter) {
    activeChips.push({
      id: `customer-${customerFilter}`,
      label: `Cliente: ${selectedCustomer?.name ?? customerFilter}`,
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

  const primaryContent = (
    <Stack spacing={1.5}>
      <Grid container spacing={1.5} alignItems="center">
        <Grid item xs={12} md={5}>
          <TextField
            size="small"
            fullWidth
            value={searchDraft}
            onChange={event => setSearchDraft(event.target.value)}
            placeholder="Buscar por referência, observação, fornecedor ou cliente"
            aria-label="Buscar movimentações"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
              endAdornment: searchDraft ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Limpar busca"
                    onClick={() => {
                      setSearchDraft('');
                      onSearchChange('');
                    }}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />
        </Grid>

        <Grid item xs={12} sm={7} md={4}>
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
                px: { xs: 1, sm: 1.5 },
                fontSize: { xs: '0.78rem', sm: '0.825rem' },
                minHeight: 40,
                whiteSpace: 'nowrap',
                textTransform: 'none',
              },
            }}
          >
            <ToggleButton value="ALL">Todos</ToggleButton>
            <ToggleButton value="payable">
              <Box
                component="span"
                sx={{
                  mr: 0.5,
                  display: { xs: 'none', sm: 'inline-flex' },
                  '& svg': { fontSize: 16 },
                }}
              >
                {PAYMENT_VISUAL_CONFIG.payable.icon}
              </Box>
              Pagamentos
            </ToggleButton>
            <ToggleButton value="receivable">
              <Box
                component="span"
                sx={{
                  mr: 0.5,
                  display: { xs: 'none', sm: 'inline-flex' },
                  '& svg': { fontSize: 16 },
                }}
              >
                {PAYMENT_VISUAL_CONFIG.receivable.icon}
              </Box>
              Recebimentos
            </ToggleButton>
          </ToggleButtonGroup>
        </Grid>

        <Grid item xs={12} sm={5} md={3}>
          <TextField
            select
            size="small"
            fullWidth
            label="Ordenar por"
            value={currentSortValue}
            onChange={event => {
              const selected = SORT_OPTIONS.find(
                opt => opt.value === event.target.value
              );
              if (selected) {
                onSortChange(selected.sortBy, selected.sortOrder);
              }
            }}
          >
            {SORT_OPTIONS.map(option => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
      </Grid>

      <Stack
        direction="row"
        spacing={0.75}
        alignItems="center"
        flexWrap="wrap"
        useFlexGap
      >
        <Typography
          variant="caption"
          fontWeight={600}
          color="text.secondary"
          sx={{ mr: 0.5 }}
        >
          Período:
        </Typography>
        {periodPresets.map(preset => {
          const range = preset.getRange();
          const isActive =
            range.from === (dateFromFilter ?? null) &&
            range.to === (dateToFilter ?? null);
          return (
            <Chip
              key={preset.id}
              label={preset.label}
              size="small"
              color={isActive ? 'primary' : 'default'}
              variant={isActive ? 'filled' : 'outlined'}
              onClick={() => applyPeriodRange(range.from, range.to)}
              sx={{
                fontWeight: isActive ? 600 : 500,
                minHeight: { xs: 34, sm: 28 },
              }}
            />
          );
        })}
      </Stack>
    </Stack>
  );

  return (
    <FilterPanel
      title="Filtros avançados"
      mode="instant"
      activeFiltersCount={activeFiltersCount}
      activeChips={activeChips}
      onClearAll={handleClearAll}
      primaryContent={primaryContent}
    >
      <Grid container spacing={2.5}>
        <Grid item xs={12} md={6}>
          <Autocomplete
            multiple
            size="small"
            disableCloseOnSelect
            options={[...PAYMENT_METHODS]}
            value={selectedMethodOptions}
            onChange={(_event, newValues) =>
              onMethodChange(newValues.map(item => item.value))
            }
            getOptionLabel={option => option.label}
            isOptionEqualToValue={(option, value) =>
              option.value === value.value
            }
            renderOption={(props, option, { selected }) => {
              const { key, ...rest } = props;
              return (
                <li key={key} {...rest}>
                  <Checkbox
                    icon={<CheckBoxOutlineBlankIcon fontSize="small" />}
                    checkedIcon={<CheckBoxIcon fontSize="small" />}
                    checked={selected}
                    size="small"
                    sx={{ mr: 1, p: 0.5 }}
                  />
                  {option.label}
                </li>
              );
            }}
            renderInput={params => (
              <TextField
                {...params}
                label="Forma de pagamento"
                placeholder={
                  selectedMethodOptions.length === 0
                    ? 'Selecione uma ou mais formas'
                    : undefined
                }
              />
            )}
          />
        </Grid>

        {normalizedType !== 'receivable' && (
          <Grid item xs={12} md={6}>
            <FilterEntityField
              label="Fornecedor"
              placeholder="Selecione um fornecedor"
              options={vendors}
              value={vendorFilter}
              onChange={onVendorChange}
              noOptionsText="Nenhum fornecedor encontrado"
            />
          </Grid>
        )}

        {normalizedType !== 'payable' && (
          <Grid item xs={12} md={6}>
            <FilterEntityField
              label="Cliente"
              placeholder="Selecione um cliente"
              options={customers}
              value={customerFilter}
              onChange={onCustomerChange}
              noOptionsText="Nenhum cliente encontrado"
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
