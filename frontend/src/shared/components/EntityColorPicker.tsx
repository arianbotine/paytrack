import React from 'react';
import { Box, Typography } from '@mui/material';
import { ENTITY_COLOR_PALETTE } from '../utils/entityColors';

interface EntityColorPickerProps {
  value?: string;
  onChange: (color: string) => void;
  label?: string;
  swatchShape?: 'circle' | 'rounded';
}

/**
 * Seletor visual da paleta canônica de cores usado em Categorias e Tags.
 */
export const EntityColorPicker: React.FC<EntityColorPickerProps> = ({
  value,
  onChange,
  label = 'Cor',
  swatchShape = 'circle',
}) => {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        {label}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {ENTITY_COLOR_PALETTE.map(color => (
          <Box
            key={color}
            onClick={() => onChange(color)}
            sx={{
              width: 32,
              height: 32,
              borderRadius: swatchShape === 'circle' ? '50%' : '4px',
              backgroundColor: color,
              cursor: 'pointer',
              border:
                value?.toUpperCase() === color
                  ? '3px solid #000'
                  : '3px solid transparent',
              '&:hover': {
                transform: 'scale(1.1)',
              },
              transition: 'all 0.2s',
            }}
          />
        ))}
      </Box>
    </Box>
  );
};
