import { useCallback, useState } from 'react';
import { usePaymentOperations } from '../../features/payments/hooks/usePayments';
import type { PaymentFormData } from '../../features/payments/types';
import type { OverpaymentIssue } from '../components/OverpaymentConfirmDialog';

/**
 * Gerencia o fluxo de submissão de pagamento/recebimento rápido com
 * confirmação explícita quando o backend sinaliza overpayment.
 */
export function useOverpaymentConfirmation(onCreateSuccess: () => void) {
  const [overpaymentConfirmOpen, setOverpaymentConfirmOpen] = useState(false);
  const [pendingPaymentData, setPendingPaymentData] =
    useState<PaymentFormData | null>(null);
  const [overpaymentIssues, setOverpaymentIssues] = useState<
    OverpaymentIssue[]
  >([]);

  const resetOverpayment = useCallback(() => {
    setOverpaymentConfirmOpen(false);
    setPendingPaymentData(null);
    setOverpaymentIssues([]);
  }, []);

  const handleSuccess = useCallback(() => {
    resetOverpayment();
    onCreateSuccess();
  }, [onCreateSuccess, resetOverpayment]);

  const { createMutation, isCreating } = usePaymentOperations({
    onCreateSuccess: handleSuccess,
  });

  const handleQuickPaymentSubmit = useCallback(
    (data: PaymentFormData) => {
      createMutation.mutate(data, {
        onError: error => {
          const code = (error as { response?: { data?: { code?: string } } })
            ?.response?.data?.code;

          if (code === 'OVERPAYMENT_CONFIRMATION_REQUIRED') {
            const issues = (
              error as {
                response?: {
                  data?: { overpayments?: OverpaymentIssue[] };
                };
              }
            )?.response?.data?.overpayments;

            setPendingPaymentData(data);
            setOverpaymentIssues(issues ?? []);
            setOverpaymentConfirmOpen(true);
          }
        },
      });
    },
    [createMutation]
  );

  const handleConfirmOverpayment = useCallback(() => {
    if (!pendingPaymentData) return;

    createMutation.mutate({
      ...pendingPaymentData,
      confirmOverpayment: true,
    });
  }, [createMutation, pendingPaymentData]);

  return {
    isCreating,
    overpaymentConfirmOpen,
    overpaymentIssues,
    resetOverpayment,
    handleQuickPaymentSubmit,
    handleConfirmOverpayment,
  };
}
