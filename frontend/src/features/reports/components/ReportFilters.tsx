import { useMemo } from 'react';
import { Grid, MenuItem, TextField, Tooltip } from '@mui/material';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CategoryIcon from '@mui/icons-material/Category';
import LabelIcon from '@mui/icons-material/Label';
import PersonIcon from '@mui/icons-material/Person';
import StoreIcon from '@mui/icons-material/Store';
import {
  useReportCategories,
  useReportCustomers,
  useReportTags,
  useReportVendors,
} from '../hooks/useReports';
import {
  calculateDateRange,
  getPeriodSummary,
  type PeriodShortcut,
} from '../utils/period-calculator';
import type {
  ReportFilters as ReportFiltersType,
  ReportGroupBy,
} from '../types';
import { useStagedFilters } from '../../../shared/hooks/useStagedFilters';
import {
  FilterDateRangeField,
  FilterEntityField,
  FilterPanel,
  type ActiveFilterChip,
  type FilterDatePreset,
} from '../../../shared/components/filters';

interface ReportFiltersProps {
  readonly filters: ReportFiltersType;
  readonly onFiltersChange: (filters: ReportFiltersType) => void;
  readonly onRefresh?: () => void;
}

const GROUP_BY_OPTIONS: { value: ReportGroupBy; label: string }[] = [
  { value: 'day', label: 'Por dia' },
  { value: 'week', label: 'Por semana' },
  { value: 'month', label: 'Por mês' },
];

const PERIOD_PRESETS: readonly FilterDatePreset[] = [
  { key: 'last7', label: 'Últimos 7 dias' },
  { key: 'last15', label: 'Últimos 15 dias' },
  { key: 'last30', label: 'Últimos 30 dias' },
  { key: 'thisWeek', label: 'Esta semana' },
  { key: 'lastWeek', label: 'Semana passada' },
  { key: 'thisMonth', label: 'Este mês' },
  { key: 'lastMonth', label: 'Mês passado' },
];

function detectActivePeriodPreset(
  startDate?: string,
  endDate?: string
): string | null {
  if (!startDate || !endDate) {
    return null;
  }
  for (const preset of PERIOD_PRESETS) {
    const range = calculateDateRange(preset.key as PeriodShortcut);
    if (range.startDate === startDate && range.endDate === endDate) {
      return preset.key;
    }
  }
  return null;
}

export function ReportFilters({
  filters,
  onFiltersChange,
  onRefresh,
}: ReportFiltersProps) {
  const validatedFilters = useMemo<ReportFiltersType>(() => {
    if (!filters.startDate || !filters.endDate) {
      const { startDate, endDate } = calculateDateRange('last30');
      return {
        ...filters,
        startDate,
        endDate,
        groupBy: filters.groupBy || 'month',
      };
    }
    return filters;
  }, [filters]);

  const {
    draft,
    hasPendingChanges,
    pendingCount,
    setDraft,
    updateDraft,
    apply,
    discard,
    applyImmediate,
  } = useStagedFilters<ReportFiltersType>({
    applied: validatedFilters,
    onApply: onFiltersChange,
  });

  const { data: categories = [] } = useReportCategories();
  const { data: tags = [] } = useReportTags();
  const { data: vendors = [] } = useReportVendors();
  const { data: customers = [] } = useReportCustomers();

  const isInvalidDateRange = Boolean(
    draft.startDate && draft.endDate && draft.startDate > draft.endDate
  );

  const activePresetKey = useMemo(
    () => detectActivePeriodPreset(draft.startDate, draft.endDate),
    [draft.startDate, draft.endDate]
  );

  const activeFiltersCount =
    (validatedFilters.categoryIds?.length ?? 0) +
    (validatedFilters.tagIds?.length ?? 0) +
    (validatedFilters.vendorIds?.length ?? 0) +
    (validatedFilters.customerIds?.length ?? 0);

  const handleSelectPreset = (presetKey: string) => {
    const { startDate, endDate } = calculateDateRange(
      presetKey as PeriodShortcut
    );
    setDraft(prev => ({
      ...prev,
      startDate,
      endDate,
    }));
  };

  const handleReset = () => {
    const { startDate, endDate } = calculateDateRange('last30');
    applyImmediate(() => ({
      startDate,
      endDate,
      groupBy: 'month',
    }));
  };

  const removeAppliedId = (
    field: 'categoryIds' | 'tagIds' | 'vendorIds' | 'customerIds',
    idToRemove: string
  ) => {
    applyImmediate(prev => {
      const nextIds = (prev[field] ?? []).filter(id => id !== idToRemove);
      return {
        ...prev,
        [field]: nextIds.length > 0 ? nextIds : undefined,
      };
    });
  };

  const activeChips: ActiveFilterChip[] = [];

  if (validatedFilters.startDate && validatedFilters.endDate) {
    activeChips.push({
      id: 'period',
      label: getPeriodSummary(
        validatedFilters.startDate,
        validatedFilters.endDate
      ),
      color: 'primary',
      icon: <CalendarMonthIcon fontSize="small" />,
    });
  }

  const groupLabel = GROUP_BY_OPTIONS.find(
    option => option.value === (validatedFilters.groupBy || 'month')
  )?.label;
  if (groupLabel) {
    activeChips.push({
      id: 'groupBy',
      label: groupLabel,
      color: 'default',
    });
  }

  for (const id of validatedFilters.categoryIds ?? []) {
    const category = categories.find(item => item.id === id);
    activeChips.push({
      id: `category-${id}`,
      label: `Categoria: ${category?.name ?? id}`,
      color: 'primary',
      dotColor: category?.color,
      icon: category?.color ? undefined : <CategoryIcon fontSize="small" />,
      onDelete: () => removeAppliedId('categoryIds', id),
    });
  }

  for (const id of validatedFilters.tagIds ?? []) {
    const tag = tags.find(item => item.id === id);
    activeChips.push({
      id: `tag-${id}`,
      label: `Tag: ${tag?.name ?? id}`,
      dotColor: tag?.color || '#64748b',
      onDelete: () => removeAppliedId('tagIds', id),
    });
  }

  for (const id of validatedFilters.vendorIds ?? []) {
    const vendor = vendors.find(item => item.id === id);
    activeChips.push({
      id: `vendor-${id}`,
      label: `Fornecedor: ${vendor?.name ?? id}`,
      color: 'secondary',
      icon: <StoreIcon fontSize="small" />,
      onDelete: () => removeAppliedId('vendorIds', id),
    });
  }

  for (const id of validatedFilters.customerIds ?? []) {
    const customer = customers.find(item => item.id === id);
    activeChips.push({
      id: `customer-${id}`,
      label: `Cliente: ${customer?.name ?? id}`,
      color: 'info',
      icon: <PersonIcon fontSize="small" />,
      onDelete: () => removeAppliedId('customerIds', id),
    });
  }

  return (
    <FilterPanel
      mode="staged"
      title="Filtros"
      activeFiltersCount={activeFiltersCount}
      activeChips={activeChips}
      onClearAll={activeFiltersCount > 0 ? handleReset : undefined}
      hasPendingChanges={hasPendingChanges}
      pendingCount={pendingCount}
      onApply={apply}
      onDiscard={discard}
      applyDisabled={!hasPendingChanges || isInvalidDateRange}
      onRefresh={onRefresh}
      primaryContent={
        <FilterDateRangeField
          startDate={draft.startDate || null}
          endDate={draft.endDate || null}
          onStartDateChange={value => updateDraft('startDate', value || '')}
          onEndDateChange={value => updateDraft('endDate', value || '')}
          startLabel="Data Início"
          endLabel="Data Fim"
          presets={PERIOD_PRESETS}
          activePresetKey={activePresetKey}
          onSelectPreset={handleSelectPreset}
          trailingContent={
            <Tooltip
              title="Define como os dados serão agrupados no gráfico: por dia, por semana ou por mês."
              placement="top"
              enterDelay={500}
            >
              <TextField
                fullWidth
                select
                label="Agrupar por"
                value={draft.groupBy || 'month'}
                onChange={event =>
                  updateDraft('groupBy', event.target.value as ReportGroupBy)
                }
                size="small"
                sx={{
                  '& .MuiOutlinedInput-root': { bgcolor: 'background.paper' },
                }}
              >
                {GROUP_BY_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Tooltip>
          }
        />
      }
    >
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <FilterEntityField
            multiple
            label="Categorias"
            placeholder="Todas as categorias"
            options={categories}
            value={draft.categoryIds ?? []}
            onChange={ids =>
              updateDraft('categoryIds', ids.length > 0 ? ids : undefined)
            }
            startIcon={<CategoryIcon fontSize="small" />}
            noOptionsText="Nenhuma categoria encontrada"
          />
        </Grid>

        <Grid item xs={12} sm={6}>
          <FilterEntityField
            multiple
            label="Tags"
            placeholder="Todas as tags"
            options={tags}
            value={draft.tagIds ?? []}
            onChange={ids =>
              updateDraft('tagIds', ids.length > 0 ? ids : undefined)
            }
            startIcon={<LabelIcon fontSize="small" />}
            noOptionsText="Nenhuma tag encontrada"
          />
        </Grid>

        <Grid item xs={12} sm={6}>
          <FilterEntityField
            multiple
            label="Fornecedores"
            placeholder="Todos os fornecedores"
            options={vendors}
            value={draft.vendorIds ?? []}
            onChange={ids =>
              updateDraft('vendorIds', ids.length > 0 ? ids : undefined)
            }
            startIcon={<StoreIcon fontSize="small" />}
            noOptionsText="Nenhum fornecedor encontrado"
          />
        </Grid>

        <Grid item xs={12} sm={6}>
          <FilterEntityField
            multiple
            label="Clientes/Devedores"
            placeholder="Todos os clientes/devedores"
            options={customers}
            value={draft.customerIds ?? []}
            onChange={ids =>
              updateDraft('customerIds', ids.length > 0 ? ids : undefined)
            }
            startIcon={<PersonIcon fontSize="small" />}
            noOptionsText="Nenhum cliente encontrado"
          />
        </Grid>
      </Grid>
    </FilterPanel>
  );
}
