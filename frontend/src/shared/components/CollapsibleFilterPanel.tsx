import React, { useState } from 'react';
import {
  Box,
  Paper,
  IconButton,
  Collapse,
  Typography,
  Badge,
  Tooltip,
} from '@mui/material';
import FilterIcon from '@mui/icons-material/FilterList';
import ClearIcon from '@mui/icons-material/Clear';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';

export interface CollapsibleFilterPanelProps {
  activeFiltersCount: number;
  onClearAll: () => void;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  title?: string;
}

export const CollapsibleFilterPanel: React.FC<CollapsibleFilterPanelProps> = ({
  activeFiltersCount,
  onClearAll,
  children,
  defaultExpanded = false,
  title = 'Filtros',
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const hasActiveFilters = activeFiltersCount > 0;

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
        onClick={() => setExpanded(prev => !prev)}
      >
        <Badge badgeContent={activeFiltersCount} color="primary">
          <FilterIcon color={hasActiveFilters ? 'primary' : 'action'} />
        </Badge>
        <Typography variant="subtitle1" fontWeight={600} sx={{ flexGrow: 1 }}>
          {title}
        </Typography>
        {hasActiveFilters && (
          <Tooltip title="Limpar todos os filtros" arrow>
            <IconButton
              size="small"
              onClick={e => {
                e.stopPropagation();
                onClearAll();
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
          {children}
        </Box>
      </Collapse>
    </Paper>
  );
};
