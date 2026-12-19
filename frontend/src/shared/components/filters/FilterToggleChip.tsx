import React from 'react';
import { Chip } from '@mui/material';

export interface FilterToggleChipProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: React.ReactElement;
  color?: 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success';
}

export const FilterToggleChip: React.FC<FilterToggleChipProps> = ({
  label,
  checked,
  onChange,
  icon,
  color = 'primary',
}) => (
  <Chip
    label={label}
    icon={icon}
    size="small"
    variant={checked ? 'filled' : 'outlined'}
    color={checked ? color : 'default'}
    aria-pressed={checked}
    onClick={() => onChange(!checked)}
    sx={{
      fontWeight: checked ? 600 : 400,
      cursor: 'pointer',
    }}
  />
);
