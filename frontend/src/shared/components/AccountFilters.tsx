import React, { useState } from 'react';
import {
  Box,
  Paper,
  Autocomplete,
  TextField,
  Chip,
  Stack,
  IconButton,
  Collapse,
  Typography,
  Grid,
  Badge,
  Tooltip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  FormControlLabel,
  Switch,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { Dayjs } from 'dayjs';
import {
  FilterList as FilterIcon,
  Clear as ClearIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  EventBusy as EventBusyIcon,
  CalendarMonth as CalendarMonthIcon,
} from '@mui/icons-material';
import { motion, AnimatePresence } from 'framer-motion';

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
}) => {
  const [expanded, setExpanded] = useState(false);

  const activeFiltersCount =
    statusFilter.length +
    (entityFilter ? 1 : 0) +
    (categoryFilter ? 1 : 0) +
    tagFilters.length +
    installmentTagFilters.length +
    (showOverdueOnly ? 1 : 0) +
    (nextDueMonth ? 1 : 0);

  const hasActiveFilters = activeFiltersCount > 0;

  const handleStatusToggle = (value: string) => {
    if (value === 'ALL') {
      onStatusChange([]);
    } else {
      const newStatus = statusFilter.includes(value)
        ? statusFilter.filter(s => s !== value)
        : [...statusFilter, value];
      onStatusChange(newStatus);
    }
  };

  const handleClearAll = () => {
    onStatusChange([]);
    onEntityChange(null);
    onCategoryChange(null);
    onTagsChange([]);
    onInstallmentTagsChange?.([]);
    onShowOverdueOnlyChange?.(false);
    onNextDueMonthChange?.(null);
  };

  const selectedEntity = entities.find(e => e.id === entityFilter);
  const selectedCategory = categories.find(c => c.id === categoryFilter);
  const selectedTags = tags.filter(t => tagFilters.includes(t.id));

  return (
    <Paper
      elevation={0}
      sx={{
        mb: 3,
        border: 1,
        borderColor: hasActiveFilters ? 'primary.main' : 'divider',
        borderRadius: 2,
        overflow: 'hidden',
        transition: 'all 0.3s ease',
      }}
    >
      {/* Filter Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          p: 2,
          bgcolor: hasActiveFilters ? 'primary.lighter' : 'background.paper',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          '&:hover': {
            bgcolor: hasActiveFilters ? 'primary.light' : 'action.hover',
          },
        }}
        onClick={() => setExpanded(!expanded)}
      >
        <Badge badgeContent={activeFiltersCount} color="primary">
          <FilterIcon color={hasActiveFilters ? 'primary' : 'action'} />
        </Badge>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flexGrow: 1 }}>
          Filtros
        </Typography>
        {hasActiveFilters && (
          <Tooltip title="Limpar todos os filtros" arrow>
            <IconButton
              size="small"
              onClick={e => {
                e.stopPropagation();
                handleClearAll();
              }}
              sx={{
                color: 'primary.main',
                '&:hover': {
                  bgcolor: 'primary.lighter',
                },
              }}
            >
              <ClearIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
      </Box>

      {/* Filter Content */}
      <Collapse in={expanded}>
        <Box sx={{ p: 3, pt: 2, bgcolor: 'background.default' }}>
          <Grid container spacing={2}>
            {/* Status Chips */}
            <Grid item xs={12}>
              <Typography
                variant="caption"
                fontWeight={600}
                color="text.secondary"
                sx={{ mb: 1, display: 'block' }}
              >
                Status
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {statusOptions.map(option => {
                  const isSelected =
                    option.value === 'ALL'
                      ? statusFilter.length === 0
                      : statusFilter.includes(option.value);

                  return (
                    <motion.div
                      key={option.value}
                      whileTap={{ scale: 0.95 }}
                      whileHover={{ scale: 1.05 }}
                    >
                      <Chip
                        label={option.label}
                        variant={isSelected ? 'filled' : 'outlined'}
                        color={isSelected ? 'primary' : 'default'}
                        onClick={() => handleStatusToggle(option.value)}
                        sx={{
                          fontWeight: isSelected ? 600 : 400,
                          transition: 'all 0.2s ease',
                          cursor: 'pointer',
                        }}
                      />
                    </motion.div>
                  );
                })}
              </Stack>
            </Grid>

            {/* Overdue Filter */}
            {onShowOverdueOnlyChange && (
              <Grid item xs={12}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 2,
                    bgcolor: showOverdueOnly
                      ? 'error.lighter'
                      : 'background.paper',
                    border: 1,
                    borderColor: showOverdueOnly ? 'error.main' : 'divider',
                    borderRadius: 1,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <FormControlLabel
                    control={
                      <Switch
                        checked={showOverdueOnly}
                        onChange={e =>
                          onShowOverdueOnlyChange(e.target.checked)
                        }
                        color="error"
                      />
                    }
                    label={
                      <Box
                        sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                      >
                        <EventBusyIcon
                          fontSize="small"
                          color={showOverdueOnly ? 'error' : 'action'}
                        />
                        <Typography
                          variant="body2"
                          fontWeight={showOverdueOnly ? 600 : 400}
                          color={
                            showOverdueOnly ? 'error.main' : 'text.primary'
                          }
                        >
                          Apenas contas com parcelas vencidas
                        </Typography>
                      </Box>
                    }
                  />
                  {showOverdueOnly && (
                    <Typography
                      variant="caption"
                      color="error.main"
                      sx={{ ml: 4, display: 'block', mt: 0.5 }}
                    >
                      Mostrando apenas contas com vencimento anterior a hoje
                    </Typography>
                  )}
                </Paper>
              </Grid>
            )}

            {/* Next Due Month Filter */}
            {onNextDueMonthChange && (
              <Grid item xs={12} md={6}>
                <DatePicker
                  label="Mês do próximo vencimento"
                  value={nextDueMonth ? dayjs(nextDueMonth + '-01') : null}
                  onChange={(newValue: Dayjs | null) => {
                    onNextDueMonthChange(
                      newValue ? newValue.format('YYYY-MM') : null
                    );
                  }}
                  views={['year', 'month']}
                  format="MMMM/YYYY"
                  slotProps={{
                    textField: {
                      size: 'small',
                      fullWidth: true,
                    },
                  }}
                />
              </Grid>
            )}

            {/* Entity (Vendor / Customer) Filter */}
            <Grid item xs={12} md={6}>
              <Autocomplete
                value={selectedEntity || null}
                onChange={(_, newValue) => {
                  onEntityChange(newValue?.id || null);
                }}
                options={entities}
                getOptionLabel={option => option.name}
                renderInput={params => (
                  <TextField
                    {...params}
                    label={entityLabel}
                    placeholder={entityPlaceholder}
                    size="small"
                  />
                )}
                renderOption={(props, option) => {
                  const { key, ...otherProps } = props;
                  return (
                    <li key={key} {...otherProps}>
                      <Typography variant="body2">{option.name}</Typography>
                    </li>
                  );
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    bgcolor: 'background.paper',
                  },
                }}
              />
            </Grid>

            {/* Category Filter */}
            <Grid item xs={12} md={6}>
              <Autocomplete
                value={selectedCategory || null}
                onChange={(_, newValue) => {
                  onCategoryChange(newValue?.id || null);
                }}
                options={categories}
                getOptionLabel={option => option.name}
                renderInput={params => (
                  <TextField
                    {...params}
                    label="Categoria"
                    placeholder="Selecione uma categoria"
                    size="small"
                  />
                )}
                renderOption={(props, option) => {
                  const { key, ...otherProps } = props;
                  return (
                    <li key={key} {...otherProps}>
                      <Box
                        sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                      >
                        <Box
                          sx={{
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            bgcolor: option.color || '#e0e0e0',
                          }}
                        />
                        <Typography variant="body2">{option.name}</Typography>
                      </Box>
                    </li>
                  );
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    bgcolor: 'background.paper',
                  },
                }}
              />
            </Grid>

            {/* Tags Filter */}
            <Grid item xs={12} md={6}>
              <Autocomplete
                multiple
                value={selectedTags}
                onChange={(_, newValue) => {
                  onTagsChange(newValue.map(tag => tag.id));
                }}
                options={tags}
                getOptionLabel={option => option.name}
                renderInput={params => (
                  <TextField
                    {...params}
                    label="Tags"
                    placeholder="Selecione tags"
                    size="small"
                  />
                )}
                renderTags={(value, getTagProps) =>
                  value.map((option, index) => (
                    <Chip
                      {...getTagProps({ index })}
                      key={option.id}
                      label={option.name}
                      size="small"
                      sx={{
                        bgcolor: option.color || '#e0e0e0',
                        color: '#fff',
                        '& .MuiChip-deleteIcon': {
                          color: 'rgba(255, 255, 255, 0.7)',
                          '&:hover': {
                            color: '#fff',
                          },
                        },
                      }}
                    />
                  ))
                }
                renderOption={(props, option) => {
                  const { key, ...otherProps } = props;
                  return (
                    <li key={key} {...otherProps}>
                      <Chip
                        label={option.name}
                        size="small"
                        sx={{
                          bgcolor: option.color || '#e0e0e0',
                          color: '#fff',
                        }}
                      />
                    </li>
                  );
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    bgcolor: 'background.paper',
                  },
                }}
              />
            </Grid>
          </Grid>

          {/* Advanced Filters Section */}
          {onInstallmentTagsChange && (
            <Box sx={{ mt: 3 }}>
              <Accordion
                disableGutters
                elevation={0}
                sx={{
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 1,
                  '&:before': { display: 'none' },
                  bgcolor: 'background.paper',
                }}
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="subtitle2" fontWeight={600}>
                      Filtros Avançados (Parcelas)
                    </Typography>
                    {installmentTagFilters.length > 0 && (
                      <Badge
                        badgeContent={installmentTagFilters.length}
                        color="secondary"
                      />
                    )}
                  </Box>
                </AccordionSummary>
                <AccordionDetails>
                  <Grid container spacing={2}>
                    <Grid item xs={12}>
                      <Autocomplete
                        multiple
                        value={tags.filter(t =>
                          installmentTagFilters.includes(t.id)
                        )}
                        onChange={(_, newValue) => {
                          onInstallmentTagsChange(newValue.map(tag => tag.id));
                        }}
                        options={tags}
                        getOptionLabel={option => option.name}
                        renderInput={params => (
                          <TextField
                            {...params}
                            label="Tags de Parcelas"
                            placeholder="Filtrar por tags das parcelas"
                            size="small"
                            helperText="Mostra contas que possuem parcelas com essas tags"
                          />
                        )}
                        renderTags={(value, getTagProps) =>
                          value.map((option, index) => (
                            <Chip
                              {...getTagProps({ index })}
                              key={option.id}
                              label={option.name}
                              size="small"
                              sx={{
                                bgcolor: option.color || '#e0e0e0',
                                color: '#fff',
                                '& .MuiChip-deleteIcon': {
                                  color: 'rgba(255, 255, 255, 0.7)',
                                  '&:hover': {
                                    color: '#fff',
                                  },
                                },
                              }}
                            />
                          ))
                        }
                        renderOption={(props, option) => {
                          const { key, ...otherProps } = props;
                          return (
                            <li key={key} {...otherProps}>
                              <Chip
                                label={option.name}
                                size="small"
                                sx={{
                                  bgcolor: option.color || '#e0e0e0',
                                  color: '#fff',
                                }}
                              />
                            </li>
                          );
                        }}
                      />
                    </Grid>
                  </Grid>
                </AccordionDetails>
              </Accordion>
            </Box>
          )}

          {/* Active Filters Summary */}
          <AnimatePresence>
            {hasActiveFilters && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <Box
                  sx={{
                    mt: 2,
                    pt: 2,
                    borderTop: 1,
                    borderColor: 'divider',
                  }}
                >
                  <Typography
                    variant="caption"
                    fontWeight={600}
                    color="text.secondary"
                    sx={{ mb: 1, display: 'block' }}
                  >
                    Filtros ativos ({activeFiltersCount})
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {showOverdueOnly && (
                      <Chip
                        label="Apenas vencidas"
                        size="small"
                        onDelete={() => onShowOverdueOnlyChange?.(false)}
                        color="error"
                        variant="outlined"
                        icon={<EventBusyIcon fontSize="small" />}
                      />
                    )}
                    {nextDueMonth && (
                      <Chip
                        label={`Próximo vencimento: ${dayjs(
                          nextDueMonth + '-01'
                        )
                          .format('MMMM [de] YYYY')
                          .replace(/^\w/, (c: string) => c.toUpperCase())}`}
                        size="small"
                        onDelete={() => onNextDueMonthChange?.(null)}
                        color="primary"
                        variant="outlined"
                        icon={<CalendarMonthIcon fontSize="small" />}
                      />
                    )}
                    {statusFilter.map(status => {
                      const option = statusOptions.find(
                        o => o.value === status
                      );
                      return (
                        <Chip
                          key={status}
                          label={option?.label}
                          size="small"
                          onDelete={() => handleStatusToggle(status)}
                          color="primary"
                          variant="outlined"
                        />
                      );
                    })}
                    {selectedEntity && (
                      <Chip
                        label={`${entityLabel}: ${selectedEntity.name}`}
                        size="small"
                        onDelete={() => onEntityChange(null)}
                        color="primary"
                        variant="outlined"
                      />
                    )}
                    {selectedCategory && (
                      <Chip
                        key={`category-${selectedCategory.id}`}
                        label={`Categoria: ${selectedCategory.name}`}
                        size="small"
                        onDelete={() => onCategoryChange(null)}
                        color="primary"
                        variant="outlined"
                        icon={
                          <Box
                            component="span"
                            sx={{
                              width: 12,
                              height: 12,
                              borderRadius: '50%',
                              bgcolor: selectedCategory.color || '#e0e0e0',
                            }}
                          />
                        }
                      />
                    )}
                    {selectedTags.map(tag => (
                      <Chip
                        key={tag.id}
                        label={tag.name}
                        size="small"
                        onDelete={() =>
                          onTagsChange(tagFilters.filter(id => id !== tag.id))
                        }
                        sx={{
                          bgcolor: tag.color || '#e0e0e0',
                          color: '#fff',
                          '& .MuiChip-deleteIcon': {
                            color: 'rgba(255, 255, 255, 0.7)',
                            '&:hover': {
                              color: '#fff',
                            },
                          },
                        }}
                      />
                    ))}
                    {installmentTagFilters.length > 0 &&
                      tags
                        .filter(t => installmentTagFilters.includes(t.id))
                        .map(tag => (
                          <Chip
                            key={`installment-${tag.id}`}
                            label={`Tag Parcela: ${tag.name}`}
                            size="small"
                            onDelete={() =>
                              onInstallmentTagsChange?.(
                                installmentTagFilters.filter(
                                  id => id !== tag.id
                                )
                              )
                            }
                            color="secondary"
                            variant="outlined"
                          />
                        ))}
                  </Stack>
                </Box>
              </motion.div>
            )}
          </AnimatePresence>
        </Box>
      </Collapse>
    </Paper>
  );
};
