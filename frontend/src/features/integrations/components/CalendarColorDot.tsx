import React from 'react';
import { Box, type SxProps, type Theme } from '@mui/material';
import { normalizeGoogleCalendarColor } from '../utils/googleCalendarColors';

interface CalendarColorDotProps {
  color?: string | null;
  size?: number;
  sx?: SxProps<Theme>;
}

/**
 * Marcador circular sólido da etiqueta visual de cor da agenda do Google Calendar,
 * com borda sutil para preservar legibilidade mesmo em tons claros da paleta.
 */
export const CalendarColorDot: React.FC<CalendarColorDotProps> = ({
  color,
  size = 10,
  sx,
}) => {
  const normalized = normalizeGoogleCalendarColor(color);
  if (!normalized) {
    return null;
  }

  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={[
        {
          display: 'inline-block',
          width: size,
          height: size,
          borderRadius: '50%',
          bgcolor: normalized,
          border: '1px solid',
          borderColor: theme =>
            theme.palette.mode === 'dark'
              ? 'rgba(255, 255, 255, 0.28)'
              : 'rgba(15, 23, 42, 0.18)',
          flexShrink: 0,
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  );
};
