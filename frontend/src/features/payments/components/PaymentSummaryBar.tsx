import React from 'react';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import DownloadIcon from '@mui/icons-material/Download';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import type { PaymentSummary } from '../types';

interface PaymentSummaryBarProps {
  summary: PaymentSummary;
  loadedCount: number;
  totalCount: number;
  isLoading: boolean;
  isRefreshing: boolean;
  isExporting: boolean;
  onRefresh: () => void;
  onExportCsv: () => void;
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
 * Faixa compacta de KPIs do recorte filtrado na tela de extrato operacional.
 */
export const PaymentSummaryBar: React.FC<PaymentSummaryBarProps> = ({
  summary,
  loadedCount,
  totalCount,
  isLoading,
  isRefreshing,
  isExporting,
  onRefresh,
  onExportCsv,
}) => {
  const netBalanceColor =
    summary.netBalance > 0
      ? 'success.main'
      : summary.netBalance < 0
        ? 'error.main'
        : 'text.primary';

  const payableHelper =
    summary.payableCount === 1
      ? '1 pagamento'
      : `${summary.payableCount} pagamentos`;
  const receivableHelper =
    summary.receivableCount === 1
      ? '1 recebimento'
      : `${summary.receivableCount} recebimentos`;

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
          label="Total Pago"
          value={summary.totalPayables}
          color="error.main"
          helperText={isLoading ? undefined : payableHelper}
          isLoading={isLoading}
        />
        <SummaryStat
          label="Total Recebido"
          value={summary.totalReceivables}
          color="success.main"
          helperText={isLoading ? undefined : receivableHelper}
          isLoading={isLoading}
        />
        <SummaryStat
          label="Saldo Líquido"
          value={summary.netBalance}
          color={netBalanceColor}
          helperText={isLoading ? undefined : 'Recebido − Pago'}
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
            ? 'Carregando movimentações...'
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

        <Button
          variant="outlined"
          size="small"
          onClick={onExportCsv}
          disabled={isLoading || isExporting || totalCount === 0}
          startIcon={<DownloadIcon fontSize="small" />}
          sx={{ minHeight: { xs: 44, sm: 36 }, textTransform: 'none' }}
        >
          {isExporting ? 'Exportando...' : 'Exportar CSV'}
        </Button>
      </Stack>
    </Paper>
  );
};
