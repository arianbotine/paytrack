import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { v4 as uuidv4 } from 'uuid';
import { api } from '../../lib/api';
import { useUIStore } from '../../lib/stores/uiStore';
import { PAYMENT_METHODS } from '../../features/payments/types';
import { formatCurrency } from '../utils/currencyUtils';
import {
  formatLocalDate,
  getNowLocalDatetimeInput,
  toUTCDatetime,
} from '../utils/dateUtils';
import {
  centsToAmount,
  sumBatchAmountCents,
  type BatchSelectableItem,
} from '../utils/batchSelection';

interface BatchPaymentDialogProps {
  open: boolean;
  mode: 'payable' | 'receivable';
  items: readonly BatchSelectableItem[];
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * Modal de confirmação para baixa em lote de múltiplas parcelas em aberto via
 * chamada única e idempotente a `POST /payments`.
 */
export const BatchPaymentDialog: React.FC<BatchPaymentDialogProps> = ({
  open,
  mode,
  items,
  onClose,
  onSuccess,
}) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const isReceivable = mode === 'receivable';
  const totalAmount = centsToAmount(sumBatchAmountCents(items));

  const [paymentDate, setPaymentDate] = useState(getNowLocalDatetimeInput());
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setPaymentDate(getNowLocalDatetimeInput());
      setPaymentMethod('PIX');
      setReference('');
      setNotes('');
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: async () => {
      const idempotencyKey = uuidv4();
      const allocations = items.map(item =>
        isReceivable
          ? {
              receivableInstallmentId: item.installmentId,
              amount: centsToAmount(Math.round(item.remainingAmount * 100)),
            }
          : {
              payableInstallmentId: item.installmentId,
              amount: centsToAmount(Math.round(item.remainingAmount * 100)),
            }
      );

      await api.post(
        '/payments',
        {
          amount: totalAmount,
          paymentDate: toUTCDatetime(paymentDate),
          paymentMethod,
          reference: reference.trim() || undefined,
          notes: notes.trim() || undefined,
          allocations,
        },
        {
          headers: {
            'Idempotency-Key': idempotencyKey,
          },
        }
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      showNotification(
        isReceivable
          ? `Recebimento em lote de ${items.length} parcela(s) registrado com sucesso!`
          : `Pagamento em lote de ${items.length} parcela(s) registrado com sucesso!`,
        'success'
      );
      onSuccess();
    },
    onError: (error: unknown) => {
      const apiMessage = (
        error as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      showNotification(
        apiMessage ||
          (isReceivable
            ? 'Não foi possível registrar o recebimento em lote.'
            : 'Não foi possível registrar o pagamento em lote.'),
        'error'
      );
    },
  });

  useEffect(() => {
    if (open && items.length === 0 && !mutation.isPending) {
      onClose();
    }
  }, [open, items.length, mutation.isPending, onClose]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (items.length === 0 || totalAmount <= 0) return;
    mutation.mutate();
  };

  return (
    <Dialog
      open={open && items.length > 0}
      onClose={mutation.isPending ? undefined : onClose}
      maxWidth="sm"
      fullWidth
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          <Typography variant="h6" component="span" fontWeight={600}>
            {isReceivable
              ? 'Registrar Recebimento em Lote'
              : 'Registrar Pagamento em Lote'}
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {items.length} {items.length === 1 ? 'parcela' : 'parcelas'} — Total{' '}
            <strong>{formatCurrency(totalAmount)}</strong>
          </Typography>
        </DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2}>
            <Box
              sx={{
                maxHeight: 180,
                overflowY: 'auto',
                p: 1.5,
                borderRadius: 1.5,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.default',
              }}
            >
              <Stack spacing={1} divider={<Divider flexItem />}>
                {items.map(item => (
                  <Box
                    key={item.installmentId}
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                    }}
                  >
                    <Box minWidth={0}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {item.counterpartyName}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {item.totalInstallments === 1
                          ? 'Parcela única'
                          : `Parcela ${item.installmentNumber}/${item.totalInstallments}`}{' '}
                        • Venc. {formatLocalDate(item.dueDate)}
                      </Typography>
                    </Box>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      sx={{
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatCurrency(item.remainingAmount)}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            </Box>

            <TextField
              label={
                isReceivable
                  ? 'Data e Hora do Recebimento'
                  : 'Data e Hora do Pagamento'
              }
              type="datetime-local"
              value={paymentDate}
              onChange={event => setPaymentDate(event.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: getNowLocalDatetimeInput() }}
              required
              fullWidth
              disabled={mutation.isPending}
            />

            <FormControl fullWidth required disabled={mutation.isPending}>
              <InputLabel>
                {isReceivable ? 'Forma de Recebimento' : 'Forma de Pagamento'}
              </InputLabel>
              <Select
                value={paymentMethod}
                label={
                  isReceivable ? 'Forma de Recebimento' : 'Forma de Pagamento'
                }
                onChange={event => setPaymentMethod(event.target.value)}
              >
                {PAYMENT_METHODS.map(method => (
                  <MenuItem key={method.value} value={method.value}>
                    {method.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Referência / Comprovante (opcional)"
              value={reference}
              onChange={event => setReference(event.target.value)}
              fullWidth
              disabled={mutation.isPending}
            />

            <TextField
              label="Observações (opcional)"
              value={notes}
              onChange={event => setNotes(event.target.value)}
              multiline
              rows={2}
              fullWidth
              disabled={mutation.isPending}
            />
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            color={isReceivable ? 'success' : 'primary'}
            disabled={mutation.isPending || items.length === 0}
            startIcon={
              mutation.isPending ? (
                <CircularProgress size={16} color="inherit" />
              ) : null
            }
          >
            {mutation.isPending ? 'Registrando...' : 'Confirmar lote'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
