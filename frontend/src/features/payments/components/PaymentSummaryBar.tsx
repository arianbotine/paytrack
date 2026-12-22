import React from 'react';
import { Button } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import {
  SummaryBarContainer,
  SummaryStat,
} from '../../../shared/components/SummaryBar';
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
    <SummaryBarContainer
      loadedCount={loadedCount}
      totalCount={totalCount}
      loadingLabel="Carregando movimentações..."
      isLoading={isLoading}
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      stats={
        <>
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
        </>
      }
      extraActions={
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
      }
    />
  );
};
