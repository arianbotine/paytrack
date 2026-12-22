import React from 'react';
import { formatCurrency } from '../utils/currencyUtils';
import type { AccountSummary } from '../hooks/useAccounts';
import { SummaryBarContainer, SummaryStat } from './SummaryBar';

interface AccountSummaryBarProps {
  mode: 'payable' | 'receivable';
  summary: AccountSummary;
  loadedCount: number;
  totalCount: number;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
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
    <SummaryBarContainer
      loadedCount={loadedCount}
      totalCount={totalCount}
      loadingLabel="Carregando contas..."
      isLoading={isLoading}
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      stats={
        <>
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
        </>
      }
    />
  );
};
