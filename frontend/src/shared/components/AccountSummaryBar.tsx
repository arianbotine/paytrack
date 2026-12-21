import React from 'react';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { formatCurrency } from '../utils/currencyUtils';
import type { AccountSummary } from '../hooks/useAccounts';

interface AccountSummaryBarProps {
  mode: 'payable' | 'receivable';
  summary: AccountSummary;
  loadedCount: number;
  totalCount: number;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}

interface SummaryStatProps {
  label: string;
  value: number;
  color: string;
  helperText?: string;
  isLoading: boolean;
}

function SummaryStat({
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

/**
 * Faixa compacta de resumo financeiro do recorte filtrado nas telas de Contas a Pagar
 * e Contas a Receber, com atualização explícita e sem exportação CSV.
 */
export const AccountSummaryBar: React.FC<AccountSummaryBarProps> = ({
  mode,
  summary,
  loadedCount,
  totalCount,
  isLoading,
  isRefreshing,
  onRefresh,
}) => {
  const settledLabel = mode === 'receivable' ? 'Total Recebido' : 'Total Pago';
  const overdueHelper =
    summary.overdueCount === 1
      ? '1 conta vencida'
      : `${summary.overdueCount} contas vencidas`;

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
        <SummaryStat
          label="Em aberto"
          value={summary.pendingAmount}
          color={mode === 'receivable' ? 'primary.main' : 'warning.dark'}
          helperText={
            isLoading
              ? undefined
              : `Total: ${formatCurrency(summary.totalAmount)}`
          }
          isLoading={isLoading}
        />
        <SummaryStat
          label="Vencido"
          value={summary.overdueAmount}
          color={summary.overdueAmount > 0 ? 'error.main' : 'text.primary'}
          helperText={isLoading ? undefined : overdueHelper}
          isLoading={isLoading}
        />
        <SummaryStat
          label={settledLabel}
          value={summary.settledAmount}
          color="success.main"
          isLoading={isLoading}
        />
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
            ? 'Carregando contas...'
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
      </Stack>
    </Paper>
  );
};
