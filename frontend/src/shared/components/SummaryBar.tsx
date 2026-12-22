import React from 'react';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { formatCurrency } from '../utils/currencyUtils';

export interface SummaryStatProps {
  label: string;
  value: number;
  color: string;
  helperText?: string;
  isLoading: boolean;
}

/**
 * Indicador monetário compacto usado nas faixas de resumo operacional.
 */
export function SummaryStat({
  label,
  value,
  color,
  helperText,
  isLoading,
}: Readonly<SummaryStatProps>) {
  return (
    <Box sx={{ minWidth: 140 }}>
      <Typography variant="caption" color="text.secondary" fontWeight={600}>
        {label}
      </Typography>
      {isLoading ? (
        <Skeleton width={110} height={28} />
      ) : (
        <Typography
          variant="h6"
          fontWeight={700}
          sx={{ color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.25 }}
        >
          {formatCurrency(value)}
        </Typography>
      )}
      {helperText && (
        <Typography variant="caption" color="text.secondary">
          {helperText}
        </Typography>
      )}
    </Box>
  );
}

interface SummaryBarContainerProps {
  stats: React.ReactNode;
  loadedCount: number;
  totalCount: number;
  loadingLabel: string;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  extraActions?: React.ReactNode;
}

/**
 * Estrutura compartilhada da faixa de resumo operacional com KPIs, contador
 * de registros carregados e ação de atualização.
 */
export const SummaryBarContainer: React.FC<SummaryBarContainerProps> = ({
  stats,
  loadedCount,
  totalCount,
  loadingLabel,
  isLoading,
  isRefreshing,
  onRefresh,
  extraActions,
}) => {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 2.5,
        borderRadius: 2,
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        alignItems: { xs: 'stretch', lg: 'center' },
        justifyContent: 'space-between',
        gap: 2,
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={{ xs: 1.5, sm: 3 }}
        flexWrap="wrap"
        useFlexGap
      >
        {stats}
      </Stack>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        justifyContent="flex-end"
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            fontVariantNumeric: 'tabular-nums',
            mr: { sm: 1 },
            textAlign: { xs: 'left', sm: 'right' },
          }}
        >
          {isLoading
            ? loadingLabel
            : `Mostrando ${loadedCount} de ${totalCount}`}
        </Typography>

        <Button
          variant="outlined"
          size="small"
          onClick={onRefresh}
          disabled={isLoading || isRefreshing}
          startIcon={<RefreshIcon fontSize="small" />}
          sx={{ minHeight: { xs: 44, sm: 36 }, textTransform: 'none' }}
        >
          {isRefreshing ? 'Atualizando...' : 'Atualizar'}
        </Button>

        {extraActions}
      </Stack>
    </Paper>
  );
};
