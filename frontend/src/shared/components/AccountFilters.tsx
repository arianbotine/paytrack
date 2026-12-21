import React from 'react';
import { Grid } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import {
  FilterChipGroup,
  FilterEntityField,
  FilterPanel,
  FilterToggleChip,
  type ActiveFilterChip,
} from './filters';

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

  nextDueMonth?: string | null;
  onNextDueMonthChange?: (month: string | null) => void;

  installmentTagFilters?: string[];
  onInstallmentTagsChange?: (tagIds: string[]) => void;

  onClearAll?: () => void;
}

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
  nextDueMonth = null,
  onNextDueMonthChange,
  installmentTagFilters = [],
  onInstallmentTagsChange,
  onClearAll,
}) => {
  const activeFiltersCount =
    statusFilter.length +
    (entityFilter ? 1 : 0) +
    (categoryFilter ? 1 : 0) +
    tagFilters.length +
    installmentTagFilters.length +
    (showOverdueOnly ? 1 : 0) +
    (nextDueMonth ? 1 : 0);

  const handleClearAll = () => {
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

  if (showOverdueOnly) {
    activeChips.push({
      id: 'overdue',
      label: 'Apenas vencidas',
      color: 'error',
      icon: <EventBusyIcon fontSize="small" />,
      onDelete: () => onShowOverdueOnlyChange?.(false),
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
      headerQuickActions={
        onShowOverdueOnlyChange ? (
          <FilterToggleChip
            label="Apenas vencidas"
            checked={showOverdueOnly}
            onChange={onShowOverdueOnlyChange}
            color="error"
            icon={<EventBusyIcon fontSize="small" />}
          />
        ) : undefined
      }
    >
      <Grid container spacing={2}>
        <Grid item xs={12}>
          <FilterChipGroup
            label="Status"
            options={statusOptions}
            selectedValues={statusFilter}
            onChange={onStatusChange}
          />
        </Grid>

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
