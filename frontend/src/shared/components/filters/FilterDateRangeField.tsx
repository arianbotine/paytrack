import React from 'react';
import { Alert, Box, Chip, Grid, Stack } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parse } from 'date-fns';

export interface FilterDatePreset {
  key: string;
  label: string;
}

export interface FilterDateRangeFieldProps {
  startDate: string | null;
  endDate: string | null;
  onStartDateChange: (value: string | null) => void;
  onEndDateChange: (value: string | null) => void;
  startLabel?: string;
  endLabel?: string;
  presets?: readonly FilterDatePreset[];
  activePresetKey?: string | null;
  onSelectPreset?: (presetKey: string) => void;
  invalidRangeMessage?: string;
  trailingContent?: React.ReactNode;
  trailingMd?: number;
}

function parseIsoDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const parsed = parse(value, 'yyyy-MM-dd', new Date());
  return isValid(parsed) ? parsed : null;
}

function formatIsoDate(value: Date | null): string | null {
  if (!value || !isValid(value)) {
    return null;
  }
  return format(value, 'yyyy-MM-dd');
}

export const FilterDateRangeField: React.FC<FilterDateRangeFieldProps> = ({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  startLabel = 'Data inicial',
  endLabel = 'Data final',
  presets,
  activePresetKey,
  onSelectPreset,
  invalidRangeMessage = 'A data inicial não pode ser maior que a data final.',
  trailingContent,
  trailingMd = 4,
}) => {
  const dateMd = trailingContent ? Math.floor((12 - trailingMd) / 2) : 6;
  const isInvalidRange = Boolean(startDate && endDate && startDate > endDate);

  return (
    <Box>
      <Grid container spacing={2} alignItems="center">
        <Grid item xs={12} sm={6} md={dateMd}>
          <DatePicker
            label={startLabel}
            value={parseIsoDate(startDate)}
            onChange={value => onStartDateChange(formatIsoDate(value))}
            format="dd/MM/yyyy"
            slotProps={{
              textField: {
                size: 'small',
                fullWidth: true,
                error: isInvalidRange,
                sx: {
                  '& .MuiOutlinedInput-root': { bgcolor: 'background.paper' },
                },
              },
              field: { clearable: true },
            }}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={dateMd}>
          <DatePicker
            label={endLabel}
            value={parseIsoDate(endDate)}
            onChange={value => onEndDateChange(formatIsoDate(value))}
            format="dd/MM/yyyy"
            slotProps={{
              textField: {
                size: 'small',
                fullWidth: true,
                error: isInvalidRange,
                sx: {
                  '& .MuiOutlinedInput-root': { bgcolor: 'background.paper' },
                },
              },
              field: { clearable: true },
            }}
          />
        </Grid>
        {trailingContent && (
          <Grid item xs={12} md={trailingMd}>
            {trailingContent}
          </Grid>
        )}
      </Grid>

      {presets && presets.length > 0 && onSelectPreset && (
        <Box sx={{ mt: 1.5, overflowX: 'auto', pb: 0.25 }}>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            sx={{ minWidth: 'max-content' }}
          >
            {presets.map(preset => {
              const isSelected = activePresetKey === preset.key;
              return (
                <Chip
                  key={preset.key}
                  label={preset.label}
                  size="small"
                  variant={isSelected ? 'filled' : 'outlined'}
                  color={isSelected ? 'primary' : 'default'}
                  aria-pressed={isSelected}
                  onClick={() => onSelectPreset(preset.key)}
                  sx={{
                    fontWeight: isSelected ? 600 : 400,
                    cursor: 'pointer',
                  }}
                />
              );
            })}
          </Stack>
        </Box>
      )}

      {isInvalidRange && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {invalidRangeMessage}
        </Alert>
      )}
    </Box>
  );
};
