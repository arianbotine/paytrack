import React from 'react';
import { Chip, Stack, Typography } from '@mui/material';

export interface FilterChipOption {
  value: string;
  label: string;
}

export interface FilterChipGroupProps {
  label?: string;
  options: readonly FilterChipOption[];
  selectedValues: string[];
  onChange: (nextValues: string[]) => void;
  allOptionValue?: string;
  allOptionLabel?: string;
  multiple?: boolean;
}

export const FilterChipGroup: React.FC<FilterChipGroupProps> = ({
  label,
  options,
  selectedValues,
  onChange,
  allOptionValue = 'ALL',
  allOptionLabel,
  multiple = true,
}) => {
  const handleToggle = (value: string) => {
    if (value === allOptionValue) {
      onChange([]);
      return;
    }

    if (!multiple) {
      onChange(selectedValues.includes(value) ? [] : [value]);
      return;
    }

    const nextValues = selectedValues.includes(value)
      ? selectedValues.filter(item => item !== value)
      : [...selectedValues, value];
    onChange(nextValues);
  };

  return (
    <div>
      {label && (
        <Typography
          variant="caption"
          fontWeight={600}
          color="text.secondary"
          sx={{ mb: 1, display: 'block' }}
        >
          {label}
        </Typography>
      )}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {allOptionLabel && (
          <Chip
            label={allOptionLabel}
            size="small"
            variant={selectedValues.length === 0 ? 'filled' : 'outlined'}
            color={selectedValues.length === 0 ? 'primary' : 'default'}
            aria-pressed={selectedValues.length === 0}
            onClick={() => handleToggle(allOptionValue)}
            sx={{
              fontWeight: selectedValues.length === 0 ? 600 : 400,
              cursor: 'pointer',
            }}
          />
        )}
        {options.map(option => {
          const isAll = option.value === allOptionValue;
          const isSelected = isAll
            ? selectedValues.length === 0
            : selectedValues.includes(option.value);

          return (
            <Chip
              key={option.value}
              label={option.label}
              size="small"
              variant={isSelected ? 'filled' : 'outlined'}
              color={isSelected ? 'primary' : 'default'}
              aria-pressed={isSelected}
              onClick={() => handleToggle(option.value)}
              sx={{
                fontWeight: isSelected ? 600 : 400,
                cursor: 'pointer',
              }}
            />
          );
        })}
      </Stack>
    </div>
  );
};
