import { api } from '../../../lib/api';
import { formatLocalDatetime } from '../../../shared/utils/dateUtils';
import {
  buildPaymentQueryParams,
  type UsePaymentsParams,
} from '../hooks/usePayments';
import { getMethodLabel, type Payment, type PaymentsResponse } from '../types';
import {
  PAYMENT_VISUAL_CONFIG,
  getAllocationCounterpartName,
  getAllocationInstallmentLabel,
  resolvePaymentVisualKind,
} from './paymentVisuals';

const EXPORT_BATCH_SIZE = 100;
const EXPORT_MAX_RECORDS = 2000;

function escapeCsvCell(value: string | number | null | undefined): string {
  const stringValue =
    value === null || value === undefined ? '' : String(value);
  if (/[;"\n\r,]/.test(stringValue)) {
    return `"${stringValue.replaceAll('"', '""')}"`;
  }
  return stringValue;
}

function formatAmountCsv(amount: number, isPayable: boolean): string {
  const signed = isPayable ? -Math.abs(amount) : amount;
  return signed.toFixed(2).replace('.', ',');
}

export interface ExportPaymentsCsvResult {
  exportedCount: number;
  truncated: boolean;
}

/**
 * Exporta as movimentações correspondentes aos filtros ativos em CSV (separador `;`,
 * BOM UTF-8 para compatibilidade com Excel em pt-BR).
 */
export async function exportPaymentsCsv(
  params: UsePaymentsParams
): Promise<ExportPaymentsCsvResult> {
  const collected: Payment[] = [];
  let skip = 0;
  let total = Infinity;

  while (skip < total && collected.length < EXPORT_MAX_RECORDS) {
    const queryParams = buildPaymentQueryParams(params);
    queryParams.set('skip', String(skip));
    queryParams.set('take', String(EXPORT_BATCH_SIZE));

    const response = await api.get<PaymentsResponse>(
      `/payments?${queryParams.toString()}`
    );
    const pageData = response.data.data ?? [];
    total = response.data.total ?? pageData.length;

    if (pageData.length === 0) break;
    collected.push(...pageData);
    skip += pageData.length;
  }

  const headers = [
    'Data/Hora',
    'Tipo',
    'Contraparte',
    'Parcela',
    'Forma de Pagamento',
    'Valor (BRL)',
    'Referência',
    'Observações',
  ];

  const rows = collected.map(payment => {
    const kind = resolvePaymentVisualKind(payment);
    const firstAlloc = payment.allocations?.[0];
    const hasMultiple = (payment.allocations?.length ?? 0) > 1;
    const counterpart = hasMultiple
      ? `${getAllocationCounterpartName(firstAlloc)} (+${payment.allocations.length - 1})`
      : getAllocationCounterpartName(firstAlloc);
    const installment = hasMultiple
      ? `${payment.allocations.length} alocações`
      : (getAllocationInstallmentLabel(firstAlloc) ?? '');

    return [
      formatLocalDatetime(payment.paymentDate),
      PAYMENT_VISUAL_CONFIG[kind].label,
      counterpart,
      installment,
      getMethodLabel(payment.method),
      formatAmountCsv(payment.amount, kind === 'payable'),
      payment.reference ?? '',
      payment.notes ?? '',
    ]
      .map(escapeCsvCell)
      .join(';');
  });

  const csvContent = `\uFEFF${[headers.join(';'), ...rows].join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pagamentos-extrato-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);

  return {
    exportedCount: collected.length,
    truncated: total > EXPORT_MAX_RECORDS,
  };
}
