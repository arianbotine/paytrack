import React from 'react';
import { Box, Typography } from '@mui/material';
import { formatChartDate, formatCurrency } from '../../../lib/utils/format';
import type { ReportGroupBy } from '../types';

interface TooltipPayloadEntry {
  color?: string;
  name?: string;
  value?: number;
}

export interface PaymentsChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  groupBy: ReportGroupBy;
}

/**
 * Tooltip compartilhado pelos gráficos de série temporal de pagamentos.
 */
export const PaymentsChartTooltip: React.FC<PaymentsChartTooltipProps> = ({
  active,
  payload,
  label,
  groupBy,
}) => {
  if (!active || !payload || payload.length === 0 || !label) {
    return null;
  }

  return (
    <Box
      sx={{
        bgcolor: 'background.paper',
        p: 1.5,
        borderRadius: 1,
        boxShadow: 2,
      }}
    >
      <Typography variant="subtitle2" gutterBottom>
        {formatChartDate(label, groupBy)}
      </Typography>
      {payload.map(entry => (
        <Typography
          key={`${entry.name ?? 'series'}-${entry.color ?? ''}`}
          variant="body2"
          sx={{ color: entry.color }}
        >
          {entry.name}: {formatCurrency(entry.value ?? 0)}
        </Typography>
      ))}
    </Box>
  );
};

export function formatPaymentsChartXAxis(
  value: string,
  groupBy: ReportGroupBy,
  isMobile: boolean
): string {
  const formatted = formatChartDate(value, groupBy);
  return isMobile ? formatted.split(' ')[0] : formatted;
}
