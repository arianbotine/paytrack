import React from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { formatLocalDatetime } from '../../../shared/utils/dateUtils';
import { getMethodLabel, type Payment } from '../types';
import {
  PAYMENT_VISUAL_CONFIG,
  getAllocationCounterpartName,
  getAllocationInstallmentLabel,
  resolvePaymentVisualKind,
} from '../utils/paymentVisuals';

interface DeletePaymentDialogProps {
  open: boolean;
  payment: Payment | null;
  isDeleting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onExited?: () => void;
}

/**
 * Diálogo contextual de estorno/exclusão de pagamento ou recebimento.
 *
 * Apresenta o resumo financeiro e todas as parcelas cujo saldo será restaurado,
 * bloqueando o fechamento enquanto a exclusão estiver em andamento.
 */
export const DeletePaymentDialog: React.FC<DeletePaymentDialogProps> = ({
  open,
  payment,
  isDeleting,
  onConfirm,
  onCancel,
  onExited,
}) => {
  const handleClose = (
    _event: object,
    reason?: 'backdropClick' | 'escapeKeyDown'
  ) => {
    if (
      isDeleting &&
      (reason === 'backdropClick' || reason === 'escapeKeyDown')
    ) {
      return;
    }
    if (!isDeleting) {
      onCancel();
    }
  };

  const kind = payment ? resolvePaymentVisualKind(payment) : 'unallocated';
  const visualConfig = PAYMENT_VISUAL_CONFIG[kind];
  const allocations = payment?.allocations ?? [];
  const hasMultipleAllocations = allocations.length > 1;
  const firstAllocation = allocations[0];
  const counterpart = getAllocationCounterpartName(firstAllocation);

  const title =
    kind === 'receivable'
      ? 'Excluir Recebimento'
      : kind === 'payable'
        ? 'Excluir Pagamento'
        : 'Excluir Movimentação';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      TransitionProps={{ onExited }}
      aria-labelledby="delete-payment-dialog-title"
    >
      <DialogTitle id="delete-payment-dialog-title" sx={{ fontWeight: 700 }}>
        {title}
      </DialogTitle>

      <DialogContent dividers>
        {payment && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Esta ação estorna a movimentação e restaura o saldo em aberto das
              parcelas vinculadas.
            </Typography>

            <Box
              sx={{
                p: 2,
                borderRadius: 1.5,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.default',
              }}
            >
              <Stack spacing={1}>
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1,
                    flexWrap: 'wrap',
                  }}
                >
                  <Typography variant="subtitle2" fontWeight={700}>
                    {counterpart}
                  </Typography>
                  <Chip
                    icon={visualConfig.icon}
                    label={visualConfig.label}
                    color={visualConfig.color}
                    size="small"
                    variant="outlined"
                  />
                </Box>

                <Typography
                  variant="h5"
                  fontWeight={700}
                  sx={{
                    color: visualConfig.textColor,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatCurrency(payment.amount)}
                </Typography>

                <Divider />

                <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                  <Typography variant="caption" color="text.secondary">
                    <strong>Data/hora:</strong>{' '}
                    {formatLocalDatetime(payment.paymentDate)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    <strong>Forma:</strong> {getMethodLabel(payment.method)}
                  </Typography>
                </Stack>

                {payment.reference && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ wordBreak: 'break-word' }}
                  >
                    <strong>Referência:</strong> {payment.reference}
                  </Typography>
                )}
              </Stack>
            </Box>

            {hasMultipleAllocations && (
              <Alert severity="warning" icon={<WarningAmberIcon />}>
                Esta movimentação está alocada em{' '}
                <strong>{allocations.length} parcelas</strong>. Todas terão o
                saldo restaurado simultaneamente.
              </Alert>
            )}

            {allocations.length > 0 && (
              <Box>
                <Typography
                  variant="caption"
                  fontWeight={600}
                  color="text.secondary"
                  sx={{ display: 'block', mb: 1 }}
                >
                  Parcelas que terão o saldo restaurado:
                </Typography>
                <Stack spacing={0.75}>
                  {allocations.map(alloc => {
                    const allocName = getAllocationCounterpartName(alloc);
                    const instLabel = getAllocationInstallmentLabel(alloc);
                    const allocIsPayable = Boolean(alloc.payableInstallment);
                    return (
                      <Box
                        key={alloc.id}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 1,
                          px: 1.5,
                          py: 1,
                          borderRadius: 1,
                          border: 1,
                          borderColor: 'divider',
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={600} noWrap>
                            {allocName}
                          </Typography>
                          {instLabel && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              Parcela {instLabel}
                            </Typography>
                          )}
                        </Box>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          sx={{
                            color: allocIsPayable
                              ? 'error.main'
                              : 'success.main',
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }}
                        >
                          {formatCurrency(alloc.amount)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onCancel} disabled={isDeleting}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={isDeleting}
          startIcon={
            isDeleting ? <CircularProgress size={16} color="inherit" /> : null
          }
        >
          {isDeleting ? 'Excluindo...' : 'Confirmar exclusão'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
