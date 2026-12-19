import React, { useId, useState } from 'react';
import {
  Badge,
  Box,
  Button,
  ButtonBase,
  Chip,
  Collapse,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ClearIcon from '@mui/icons-material/Clear';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FilterListIcon from '@mui/icons-material/FilterList';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';

export interface ActiveFilterChip {
  id: string;
  label: string;
  onDelete?: () => void;
  color?: 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'warning';
  dotColor?: string;
  icon?: React.ReactElement;
}

export interface FilterPanelProps {
  title?: string;
  mode?: 'instant' | 'staged';
  collapsible?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  activeFiltersCount?: number;
  activeChips?: ActiveFilterChip[];
  onClearAll?: () => void;
  clearAllLabel?: string;
  headerQuickActions?: React.ReactNode;
  primaryContent?: React.ReactNode;
  children?: React.ReactNode;
  hasPendingChanges?: boolean;
  pendingCount?: number;
  onApply?: () => void;
  onDiscard?: () => void;
  applyLabel?: string;
  applyDisabled?: boolean;
  onRefresh?: () => void;
  sx?: object;
}

function isInteractiveOverlayOpen(): boolean {
  return Boolean(
    document.querySelector(
      '[role="listbox"], [role="dialog"], .MuiPickersPopper-root'
    )
  );
}

/**
 * Shell compartilhado para painéis de filtro financeiros.
 *
 * Mantém o cabeçalho acessível por teclado, renderiza chips ativos sempre fora da
 * área recolhível e suporta aplicação imediata (`instant`) ou em lote (`staged`).
 */
export const FilterPanel: React.FC<FilterPanelProps> = ({
  title = 'Filtros',
  mode = 'instant',
  collapsible = true,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange,
  activeFiltersCount,
  activeChips = [],
  onClearAll,
  clearAllLabel = 'Limpar tudo',
  headerQuickActions,
  primaryContent,
  children,
  hasPendingChanges = false,
  pendingCount = 0,
  onApply,
  onDiscard,
  applyLabel = 'Aplicar Filtros',
  applyDisabled,
  onRefresh,
  sx,
}) => {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const contentId = useId();
  const expanded = controlledExpanded ?? internalExpanded;

  const setExpanded = (next: boolean) => {
    if (controlledExpanded === undefined) {
      setInternalExpanded(next);
    }
    onExpandedChange?.(next);
  };

  const resolvedActiveCount = activeFiltersCount ?? activeChips.length;
  const hasActiveFilters = resolvedActiveCount > 0;
  const showChipsBar = activeChips.length > 0;
  const isStaged = mode === 'staged';
  const resolvedApplyDisabled = applyDisabled ?? !hasPendingChanges;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'Escape' &&
      collapsible &&
      expanded &&
      !isInteractiveOverlayOpen()
    ) {
      event.stopPropagation();
      setExpanded(false);
    }
  };

  const pendingBadgeText =
    pendingCount === 1 ? '1 pendente' : `${pendingCount} pendentes`;

  const resolvedApplyText =
    hasPendingChanges && pendingCount > 0
      ? `${applyLabel} (${pendingCount})`
      : hasPendingChanges
        ? applyLabel
        : 'Filtros Aplicados';

  return (
    <Paper
      elevation={0}
      variant="outlined"
      onKeyDown={handleKeyDown}
      sx={{
        mb: 3,
        borderColor: hasPendingChanges
          ? 'primary.main'
          : hasActiveFilters
            ? 'primary.light'
            : 'divider',
        borderRadius: 2,
        overflow: 'hidden',
        transition: 'border-color 180ms ease',
        ...sx,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1.5,
          px: 2,
          py: 1.25,
          bgcolor: hasActiveFilters ? 'primary.lighter' : 'background.paper',
        }}
      >
        {collapsible ? (
          <ButtonBase
            type="button"
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={() => setExpanded(!expanded)}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1.25,
              py: 0.5,
              pr: 1,
              borderRadius: 1,
              textAlign: 'left',
              flex: '1 1 auto',
              minWidth: 140,
              justifyContent: 'flex-start',
              '&.Mui-focusVisible': {
                outline: '2px solid',
                outlineColor: 'primary.main',
                outlineOffset: 2,
              },
            }}
          >
            <Badge
              badgeContent={resolvedActiveCount}
              color="primary"
              invisible={resolvedActiveCount === 0}
            >
              <FilterListIcon
                fontSize="small"
                color={hasActiveFilters ? 'primary' : 'action'}
              />
            </Badge>
            <Typography variant="subtitle1" fontWeight={600} component="span">
              {title}
            </Typography>
            {isStaged && hasPendingChanges && pendingCount > 0 && (
              <Chip
                label={pendingBadgeText}
                size="small"
                color="warning"
                variant="outlined"
                sx={{ fontWeight: 500, height: 22 }}
              />
            )}
          </ButtonBase>
        ) : (
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1.25,
              flex: '1 1 auto',
              minWidth: 140,
            }}
          >
            <Badge
              badgeContent={resolvedActiveCount}
              color="primary"
              invisible={resolvedActiveCount === 0}
            >
              <FilterListIcon
                fontSize="small"
                color={hasActiveFilters ? 'primary' : 'action'}
              />
            </Badge>
            <Typography variant="subtitle1" fontWeight={600} component="h2">
              {title}
            </Typography>
            {isStaged && hasPendingChanges && pendingCount > 0 && (
              <Chip
                label={pendingBadgeText}
                size="small"
                color="warning"
                variant="outlined"
                sx={{ fontWeight: 500, height: 22 }}
              />
            )}
          </Box>
        )}

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
            ml: 'auto',
          }}
        >
          {headerQuickActions}

          {hasActiveFilters && onClearAll && (
            <Button
              size="small"
              color="inherit"
              onClick={onClearAll}
              startIcon={<ClearIcon fontSize="small" />}
              sx={{
                textTransform: 'none',
                color: 'text.secondary',
                '&:hover': { color: 'text.primary' },
              }}
            >
              {clearAllLabel}
            </Button>
          )}

          {isStaged && hasPendingChanges && onDiscard && (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={onDiscard}
              sx={{ textTransform: 'none' }}
            >
              Descartar
            </Button>
          )}

          {isStaged && onApply && (
            <Button
              size="small"
              variant="contained"
              onClick={onApply}
              disabled={resolvedApplyDisabled}
              startIcon={<SearchIcon fontSize="small" />}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {applyLabel === 'Aplicar Filtros'
                ? resolvedApplyText
                : applyLabel}
            </Button>
          )}

          {onRefresh && (
            <Tooltip title="Recarregar dados com os filtros aplicados">
              <IconButton
                size="small"
                aria-label="Recarregar dados"
                onClick={onRefresh}
              >
                <RefreshIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          {collapsible && (
            <Tooltip title={expanded ? 'Recolher filtros' : 'Expandir filtros'}>
              <IconButton
                size="small"
                aria-label={expanded ? 'Recolher filtros' : 'Expandir filtros'}
                aria-expanded={expanded}
                aria-controls={contentId}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? (
                  <ExpandLessIcon fontSize="small" />
                ) : (
                  <ExpandMoreIcon fontSize="small" />
                )}
              </IconButton>
            </Tooltip>
          )}
        </Box>
      </Box>

      {primaryContent && (
        <Box
          sx={{
            px: 2,
            py: 1.5,
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          {primaryContent}
        </Box>
      )}

      {showChipsBar && (
        <Box
          sx={{
            px: 2,
            py: 1.25,
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: theme => alpha(theme.palette.primary.main, 0.03),
          }}
          aria-label="Filtros ativos"
        >
          <Stack
            direction="row"
            spacing={1}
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
              Ativos:
            </Typography>
            {activeChips.map(chip => (
              <Chip
                key={chip.id}
                label={chip.label}
                size="small"
                variant="outlined"
                color={chip.dotColor ? 'default' : (chip.color ?? 'primary')}
                onDelete={chip.onDelete}
                icon={
                  chip.dotColor ? (
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        bgcolor: chip.dotColor,
                        ml: 0.75,
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    chip.icon
                  )
                }
                sx={
                  chip.dotColor
                    ? {
                        bgcolor: alpha(chip.dotColor, 0.12),
                        borderColor: alpha(chip.dotColor, 0.45),
                        color: 'text.primary',
                      }
                    : undefined
                }
              />
            ))}
          </Stack>
        </Box>
      )}

      {children &&
        (collapsible ? (
          <Collapse in={expanded} id={contentId}>
            <Divider />
            <Box sx={{ p: 2.5, bgcolor: 'background.default' }}>{children}</Box>
          </Collapse>
        ) : (
          <Box
            id={contentId}
            sx={{
              px: 2,
              py: 2,
              borderTop: 1,
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            {children}
          </Box>
        ))}
    </Paper>
  );
};
