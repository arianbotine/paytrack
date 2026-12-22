import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { ConfirmDialog } from './ConfirmDialog';
import { formatCurrency } from '../utils/currencyUtils';

export interface OverpaymentIssue {
  installmentId: string;
  installmentNumber: number;
  accountType: 'PAYABLE' | 'RECEIVABLE';
  currentAmount: number;
  currentPaidOrReceivedAmount: number;
  remainingAmount: number;
  allocationAmount: number;
  extraAmount: number;
}

interface OverpaymentConfirmDialogProps {
  open: boolean;
  issues: OverpaymentIssue[];
  operationLabel: 'pagamento' | 'recebimento';
  onConfirm: () => void;
  onCancel: () => void;
  isLoading: boolean;
}

/**
 * Diálogo de confirmação exibido quando o valor informado excede o saldo pendente
 * de uma ou mais parcelas, detalhando o acréscimo antes de confirmar o lançamento.
 */
export const OverpaymentConfirmDialog: React.FC<
  OverpaymentConfirmDialogProps
> = ({ open, issues, operationLabel, onConfirm, onCancel, isLoading }) => {
  const message =
    issues.length > 0
      ? `O valor informado excede o saldo pendente. Ao confirmar, o valor da parcela será ajustado para ${
          issues.length > 1 ? 'os valores informados' : 'o valor informado'
        } e o ${operationLabel} será registrado.`
      : `O valor informado é maior que o saldo da parcela. Ao confirmar, o sistema ajustará o valor da parcela e registrará o ${operationLabel}.`;

  return (
    <ConfirmDialog
      open={open}
      title="Valor maior que o saldo da parcela"
      message={message}
      details={
        issues.length > 0 ? (
          <Stack spacing={1}>
            {issues.map(issue => (
              <Box
                key={issue.installmentId}
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  border: 1,
                  borderColor: 'warning.light',
                  bgcolor: 'background.default',
                }}
              >
                <Typography
                  variant="body2"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Saldo atual:{' '}
                  <strong>{formatCurrency(issue.remainingAmount)}</strong>
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Valor informado:{' '}
                  <strong>{formatCurrency(issue.allocationAmount)}</strong>
                </Typography>
                <Typography
                  variant="body2"
                  color="warning.dark"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  Acréscimo na parcela:{' '}
                  <strong>+{formatCurrency(issue.extraAmount)}</strong>
                </Typography>
              </Box>
            ))}
          </Stack>
        ) : undefined
      }
      confirmColor="warning"
      confirmLabel="Confirmar e Registrar"
      onConfirm={onConfirm}
      onCancel={onCancel}
      isLoading={isLoading}
    />
  );
};
