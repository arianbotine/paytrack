import React, { useEffect, useState } from 'react';
import {
  Box,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import {
  FilterChipGroup,
  FilterEntityField,
  FilterPanel,
  type ActiveFilterChip,
} from './filters';
import type { DueDatePreset } from '../utils/filterSearchParams';

export interface AccountFilterEntity {
  id: string;
  name: string;
}

export interface AccountFilterColoredItem {
  id: string;
  name: string;
  color?: string;
}

export interface AccountFilterStatusOption {
  value: string;
  label: string;
}

export interface AccountFiltersProps {
  statusOptions: readonly AccountFilterStatusOption[];
  statusFilter: string[];
  onStatusChange: (status: string[]) => void;

  entityLabel: string;
  entityPlaceholder: string;
  entityFilter: string | null;
  onEntityChange: (entityId: string | null) => void;
  entities: AccountFilterEntity[];

  categoryFilter: string | null;
  onCategoryChange: (categoryId: string | null) => void;
  categories: AccountFilterColoredItem[];

  tagFilters: string[];
  onTagsChange: (tagIds: string[]) => void;
  tags: AccountFilterColoredItem[];

  showOverdueOnly?: boolean;
  onShowOverdueOnlyChange?: (show: boolean) => void;

  duePreset?: DueDatePreset | null;
  onDuePresetChange?: (preset: DueDatePreset | null) => void;

  searchFilter?: string;
  onSearchChange?: (search: string) => void;

  nextDueMonth?: string | null;
  onNextDueMonthChange?: (month: string | null) => void;

  installmentTagFilters?: string[];
  onInstallmentTagsChange?: (tagIds: string[]) => void;

  onClearAll?: () => void;
}

const DUE_PRESET_OPTIONS: ReadonlyArray<{
  value: DueDatePreset;
  label: string;
  color: 'error' | 'primary';
}> = [
  { value: 'overdue', label: 'Vencidas', color: 'error' },
  { value: 'today', label: 'Hoje', color: 'primary' },
  { value: 'next7', label: '7 dias', color: 'primary' },
  { value: 'thisMonth', label: 'Este mês', color: 'primary' },
];

export type BaseAccountFiltersProps = Omit<
  AccountFiltersProps,
  | 'statusOptions'
  | 'entityLabel'
  | 'entityPlaceholder'
  | 'entityFilter'
  | 'onEntityChange'
  | 'entities'
>;

function formatMonthChipLabel(month: string): string {
  const parsed = parse(month, 'yyyy-MM', new Date());
  if (!isValid(parsed)) {
    return month;
  }
  const formatted = format(parsed, "MMMM 'de' yyyy", { locale: ptBR });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export const AccountFilters: React.FC<AccountFiltersProps> = ({
  statusOptions,
  statusFilter,
  onStatusChange,
  entityLabel,
  entityPlaceholder,
  entityFilter,
  onEntityChange,
  entities,
  categoryFilter,
  onCategoryChange,
  categories,
  tagFilters,
  onTagsChange,
  tags,
  showOverdueOnly = false,
  onShowOverdueOnlyChange,
  duePreset = null,
  onDuePresetChange,
  searchFilter = '',
  onSearchChange,
  nextDueMonth = null,
  onNextDueMonthChange,
  installmentTagFilters = [],
  onInstallmentTagsChange,
  onClearAll,
}) => {
  const [searchDraft, setSearchDraft] = useState(searchFilter);

  useEffect(() => {
    setSearchDraft(searchFilter);
  }, [searchFilter]);

  useEffect(() => {
    if (!onSearchChange) return;
    const trimmedDraft = searchDraft.trim();
    if (trimmedDraft === searchFilter.trim()) return;
    const timer = window.setTimeout(() => {
      onSearchChange(trimmedDraft);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchDraft, searchFilter, onSearchChange]);

  const effectivePreset: DueDatePreset | null =
    duePreset ?? (showOverdueOnly ? 'overdue' : null);

  const handleTogglePreset = (preset: DueDatePreset) => {
    const nextPreset = effectivePreset === preset ? null : preset;
    if (onDuePresetChange) {
      onDuePresetChange(nextPreset);
      return;
    }
    if (preset === 'overdue' && onShowOverdueOnlyChange) {
      onShowOverdueOnlyChange(nextPreset === 'overdue');
    }
  };

  const activeFiltersCount =
    statusFilter.length +
    (entityFilter ? 1 : 0) +
    (categoryFilter ? 1 : 0) +
    tagFilters.length +
    installmentTagFilters.length +
    (effectivePreset ? 1 : 0) +
    (nextDueMonth ? 1 : 0) +
    (searchFilter.trim() ? 1 : 0);

  const handleClearAll = () => {
    setSearchDraft('');
    if (onClearAll) {
      onClearAll();
      return;
    }
    onStatusChange([]);
    onEntityChange(null);
    onCategoryChange(null);
    onTagsChange([]);
    onInstallmentTagsChange?.([]);
    onShowOverdueOnlyChange?.(false);
    onDuePresetChange?.(null);
    onSearchChange?.('');
    onNextDueMonthChange?.(null);
  };

  const selectedEntity = entities.find(entity => entity.id === entityFilter);
  const selectedCategory = categories.find(
    category => category.id === categoryFilter
  );
  const selectedTags = tags.filter(tag => tagFilters.includes(tag.id));
  const selectedInstallmentTags = tags.filter(tag =>
    installmentTagFilters.includes(tag.id)
  );

  const activeChips: ActiveFilterChip[] = [];

  if (searchFilter.trim()) {
    activeChips.push({
      id: 'search',
      label: `Busca: "${searchFilter.trim()}"`,
      color: 'primary',
      icon: <SearchIcon fontSize="small" />,
      onDelete: () => {
        setSearchDraft('');
        onSearchChange?.('');
      },
    });
  }

  if (effectivePreset) {
    const presetMeta = DUE_PRESET_OPTIONS.find(
      option => option.value === effectivePreset
    );
    activeChips.push({
      id: `preset-${effectivePreset}`,
      label:
        effectivePreset === 'overdue'
          ? 'Apenas vencidas'
          : `Vencimento: ${presetMeta?.label ?? effectivePreset}`,
      color: effectivePreset === 'overdue' ? 'error' : 'primary',
      icon:
        effectivePreset === 'overdue' ? (
          <EventBusyIcon fontSize="small" />
        ) : (
          <CalendarMonthIcon fontSize="small" />
        ),
      onDelete: () => {
        if (onDuePresetChange) {
          onDuePresetChange(null);
        } else {
          onShowOverdueOnlyChange?.(false);
        }
      },
    });
  }

  if (nextDueMonth) {
    activeChips.push({
      id: 'nextDueMonth',
      label: `Próximo vencimento: ${formatMonthChipLabel(nextDueMonth)}`,
      color: 'primary',
      icon: <CalendarMonthIcon fontSize="small" />,
      onDelete: () => onNextDueMonthChange?.(null),
    });
  }

  for (const status of statusFilter) {
    const option = statusOptions.find(item => item.value === status);
    activeChips.push({
      id: `status-${status}`,
      label: option?.label ?? status,
      color: 'primary',
      onDelete: () => onStatusChange(statusFilter.filter(s => s !== status)),
    });
  }

  if (entityFilter) {
    activeChips.push({
      id: `entity-${entityFilter}`,
      label: `${entityLabel}: ${selectedEntity?.name ?? entityFilter}`,
      color: 'primary',
      onDelete: () => onEntityChange(null),
    });
  }

  if (categoryFilter) {
    activeChips.push({
      id: `category-${categoryFilter}`,
      label: `Categoria: ${selectedCategory?.name ?? categoryFilter}`,
      dotColor: selectedCategory?.color,
      color: 'primary',
      onDelete: () => onCategoryChange(null),
    });
  }

  for (const tag of selectedTags) {
    activeChips.push({
      id: `tag-${tag.id}`,
      label: tag.name,
      dotColor: tag.color || '#64748b',
      onDelete: () => onTagsChange(tagFilters.filter(id => id !== tag.id)),
    });
  }

  for (const tag of selectedInstallmentTags) {
    activeChips.push({
      id: `installment-tag-${tag.id}`,
      label: `Tag Parcela: ${tag.name}`,
      dotColor: tag.color,
      color: 'secondary',
      onDelete: () =>
        onInstallmentTagsChange?.(
          installmentTagFilters.filter(id => id !== tag.id)
        ),
    });
  }

  return (
    <FilterPanel
      mode="instant"
      activeFiltersCount={activeFiltersCount}
      activeChips={activeChips}
      onClearAll={handleClearAll}
      primaryContent={
        <Stack spacing={1.5}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              gap: 1.5,
              alignItems: { xs: 'stretch', md: 'center' },
            }}
          >
            {onSearchChange && (
              <TextField
                size="small"
                fullWidth
                value={searchDraft}
                onChange={event => setSearchDraft(event.target.value)}
                placeholder={`Buscar por ${entityLabel.toLowerCase()}, observação ou categoria`}
                inputProps={{
                  'aria-label': `Buscar por ${entityLabel.toLowerCase()}, observação ou categoria`,
                }}
                sx={{
                  maxWidth: { md: 420 },
                  '& .MuiOutlinedInput-root': { bgcolor: 'background.paper' },
                }}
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
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />
            )}

            {(onDuePresetChange || onShowOverdueOnlyChange) && (
              <Stack
                direction="row"
                spacing={0.75}
                flexWrap="wrap"
                useFlexGap
                role="group"
                aria-label="Atalhos rápidos de vencimento"
              >
                {DUE_PRESET_OPTIONS.filter(
                  option => onDuePresetChange || option.value === 'overdue'
                ).map(option => {
                  const selected = effectivePreset === option.value;
                  return (
                    <Chip
                      key={option.value}
                      label={option.label}
                      size="small"
                      clickable
                      color={selected ? option.color : 'default'}
                      variant={selected ? 'filled' : 'outlined'}
                      icon={
                        option.value === 'overdue' ? (
                          <EventBusyIcon fontSize="small" />
                        ) : undefined
                      }
                      aria-pressed={selected}
                      onClick={() => handleTogglePreset(option.value)}
                      sx={{ minHeight: { xs: 36, sm: 30 } }}
                    />
                  );
                })}
              </Stack>
            )}
          </Box>

          <FilterChipGroup
            label="Status"
            options={statusOptions}
            selectedValues={statusFilter}
            onChange={onStatusChange}
          />
        </Stack>
      }
    >
      <Grid container spacing={2}>
        {onNextDueMonthChange && (
          <Grid item xs={12} md={6}>
            <DatePicker
              label="Mês do próximo vencimento"
              value={
                nextDueMonth ? parse(nextDueMonth, 'yyyy-MM', new Date()) : null
              }
              onChange={(newValue: Date | null) => {
                onNextDueMonthChange(
                  newValue && isValid(newValue)
                    ? format(newValue, 'yyyy-MM')
                    : null
                );
              }}
              views={['year', 'month']}
              format="MMMM/yyyy"
              slotProps={{
                textField: {
                  size: 'small',
                  fullWidth: true,
                  sx: {
                    '& .MuiOutlinedInput-root': {
                      bgcolor: 'background.paper',
                    },
                  },
                },
                field: { clearable: true },
              }}
            />
          </Grid>
        )}

        <Grid item xs={12} md={6}>
          <FilterEntityField
            label={entityLabel}
            placeholder={entityPlaceholder}
            options={entities}
            value={entityFilter}
            onChange={onEntityChange}
            noOptionsText={`Nenhum ${entityLabel.toLowerCase()} encontrado`}
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <FilterEntityField
            label="Categoria"
            placeholder="Selecione uma categoria"
            options={categories}
            value={categoryFilter}
            onChange={onCategoryChange}
            noOptionsText="Nenhuma categoria encontrada"
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <FilterEntityField
            multiple
            label="Tags"
            placeholder="Selecione tags"
            helperText="Filtra pelas tags atribuídas à conta principal"
            options={tags}
            value={tagFilters}
            onChange={onTagsChange}
            noOptionsText="Nenhuma tag encontrada"
          />
        </Grid>

        {onInstallmentTagsChange && (
          <Grid item xs={12} md={6}>
            <FilterEntityField
              multiple
              label="Tags de Parcelas"
              placeholder="Filtrar por tags das parcelas"
              helperText="Mostra contas que possuem parcelas com essas tags"
              options={tags}
              value={installmentTagFilters}
              onChange={onInstallmentTagsChange}
              noOptionsText="Nenhuma tag encontrada"
            />
          </Grid>
        )}
      </Grid>
    </FilterPanel>
  );
};
