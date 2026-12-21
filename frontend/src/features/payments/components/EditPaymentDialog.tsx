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
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format, isValid, parseISO } from 'date-fns';
import { PAYMENT_METHODS, type Payment } from '../types';
import { useUpdatePayment } from '../hooks/usePayments';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { toLocalDatetimeInput } from '../../../shared/utils/dateUtils';
import {
  PAYMENT_VISUAL_CONFIG,
  getAllocationCounterpartName,
  getAllocationInstallmentLabel,
  resolvePaymentVisualKind,
} from '../utils/paymentVisuals';

const updatePaymentSchema = z.object({
  paymentDate: z.string().min(1, 'Data de registro é obrigatória'),
  paymentMethod: z.string().optional(),
  reference: z.string().optional(),
  notes: z.string().optional(),
});

type UpdatePaymentFormData = z.infer<typeof updatePaymentSchema>;

interface EditPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  payment: Payment | null;
}

export const EditPaymentDialog: React.FC<EditPaymentDialogProps> = ({
  open,
  onClose,
  onExited,
  payment,
}) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const updateMutation = useUpdatePayment(onClose);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UpdatePaymentFormData>({
    resolver: zodResolver(updatePaymentSchema),
    defaultValues: {
      paymentDate: '',
      paymentMethod: '',
      reference: '',
      notes: '',
    },
  });

  React.useEffect(() => {
    if (payment && open) {
      reset({
        paymentDate: toLocalDatetimeInput(payment.paymentDate),
        paymentMethod: payment.method || '',
        reference: payment.reference || '',
        notes: payment.notes || '',
      });
    }
  }, [payment, open, reset]);

  const onSubmit = (data: UpdatePaymentFormData) => {
    if (!payment) return;

    updateMutation.mutate({
      id: payment.id,
      data: {
        paymentDate: data.paymentDate,
        paymentMethod: data.paymentMethod,
        reference: data.reference,
        notes: data.notes,
      },
    });
  };

  const handleClose = () => {
    if (!updateMutation.isPending) {
      onClose();
    }
  };

  const kind = payment ? resolvePaymentVisualKind(payment) : 'unallocated';
  const visualConfig = PAYMENT_VISUAL_CONFIG[kind];
  const allocations = payment?.allocations ?? [];
  const firstAllocation = allocations[0];
  const entityName = getAllocationCounterpartName(firstAllocation);
  const installmentLabel = getAllocationInstallmentLabel(firstAllocation);
  const title =
    kind === 'receivable'
      ? 'Editar Recebimento'
      : kind === 'payable'
        ? 'Editar Pagamento'
        : 'Editar Movimentação';

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      fullScreen={fullScreen}
      TransitionProps={{
        onExited: () => {
          reset();
          onExited?.();
        },
      }}
      PaperProps={{
        sx: fullScreen ? { height: '100dvh', maxHeight: '100dvh' } : undefined,
      }}
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        style={
          fullScreen
            ? {
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                minHeight: 0,
              }
            : undefined
        }
      >
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            ...(fullScreen
              ? {
                  borderBottom: 1,
                  borderColor: 'divider',
                  px: 2,
                  py: 1.5,
                }
              : {}),
          }}
        >
          <Typography variant="h6" component="span" fontWeight={600}>
            {title}
          </Typography>
          <IconButton
            onClick={handleClose}
            aria-label="Fechar"
            edge="end"
            disabled={updateMutation.isPending}
            sx={{ minWidth: 44, minHeight: 44 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent
          sx={
            fullScreen
              ? { flex: 1, overflowY: 'auto', px: 2, py: 2 }
              : undefined
          }
        >
          {payment && (
            <Stack spacing={2} sx={{ mb: 2.5, mt: 1 }}>
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  border: 1,
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  spacing={1}
                  flexWrap="wrap"
                  useFlexGap
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary">
                      {kind === 'receivable'
                        ? 'Recebimento de'
                        : kind === 'payable'
                          ? 'Pagamento para'
                          : 'Movimentação'}
                    </Typography>
                    <Typography variant="body2" fontWeight={700} noWrap>
                      {entityName}
                    </Typography>
                    {allocations.length > 1 ? (
                      <Typography variant="caption" color="text.secondary">
                        {allocations.length} parcelas alocadas
                      </Typography>
                    ) : (
                      installmentLabel && (
                        <Typography variant="caption" color="text.secondary">
                          Parcela {installmentLabel}
                        </Typography>
                      )
                    )}
                  </Box>

                  <Stack alignItems="flex-end" spacing={0.5}>
                    <Typography
                      variant="subtitle1"
                      fontWeight={700}
                      sx={{
                        color: visualConfig.textColor,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatCurrency(payment.amount)}
                    </Typography>
                    <Chip
                      icon={visualConfig.icon}
                      label={visualConfig.label}
                      color={visualConfig.color}
                      size="small"
                      variant="outlined"
                    />
                  </Stack>
                </Stack>
              </Box>

              <Alert severity="info" sx={{ py: 0.5 }}>
                Para alterar o valor ou as parcelas vinculadas, estorne esta
                movimentação e registre uma nova baixa.
              </Alert>
            </Stack>
          )}

          <Stack spacing={2.5}>
            <Controller
              name="paymentDate"
              control={control}
              render={({ field }) => (
                <DateTimePicker
                  label="Data de Registro *"
                  value={field.value ? parseISO(field.value) : null}
                  onChange={(newValue: Date | null) => {
                    field.onChange(
                      newValue && isValid(newValue)
                        ? format(newValue, "yyyy-MM-dd'T'HH:mm")
                        : ''
                    );
                  }}
                  format="dd/MM/yyyy HH:mm"
                  ampm={false}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      error: !!errors.paymentDate,
                      helperText: errors.paymentDate?.message,
                    },
                  }}
                />
              )}
            />

            <Controller
              name="paymentMethod"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label="Forma de Pagamento"
                  fullWidth
                  error={!!errors.paymentMethod}
                  helperText={errors.paymentMethod?.message}
                >
                  {PAYMENT_METHODS.map(method => (
                    <MenuItem key={method.value} value={method.value}>
                      {method.label}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />

            <Controller
              name="reference"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Referência"
                  placeholder="Ex: Comprovante PIX 123456"
                  fullWidth
                  error={!!errors.reference}
                  helperText={errors.reference?.message}
                />
              )}
            />

            <Controller
              name="notes"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Observações"
                  multiline
                  rows={3}
                  fullWidth
                  error={!!errors.notes}
                  helperText={errors.notes?.message}
                />
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions
          sx={
            fullScreen
              ? {
                  borderTop: 1,
                  borderColor: 'divider',
                  px: 2,
                  pt: 1.5,
                  pb: 'max(16px, env(safe-area-inset-bottom))',
                  gap: 1,
                  '& .MuiButton-root': {
                    minHeight: 44,
                    flex: 1,
                  },
                }
              : undefined
          }
        >
          <Button onClick={handleClose} disabled={updateMutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={updateMutation.isPending}
            startIcon={
              updateMutation.isPending ? (
                <CircularProgress size={20} color="inherit" />
              ) : null
            }
          >
            Salvar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
