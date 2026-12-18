import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Stack,
  Box,
  Typography,
  CircularProgress,
  IconButton,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format, isValid, parseISO } from 'date-fns';
import { PAYMENT_METHODS, Payment } from '../types';
import { useUpdatePayment } from '../hooks/usePayments';
import { toLocalDatetimeInput } from '../../../shared/utils/dateUtils';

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
  payment: Payment | null;
}

export const EditPaymentDialog: React.FC<EditPaymentDialogProps> = ({
  open,
  onClose,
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
      reset();
      onClose();
    }
  };

  if (!payment) return null;

  const isPayable = !!payment.allocations[0]?.payableInstallment;
  const allocation = payment.allocations[0];
  const entityName = isPayable
    ? allocation?.payableInstallment?.payable?.vendor.name
    : allocation?.receivableInstallment?.receivable?.customer.name;

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      fullScreen={fullScreen}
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
            Editar Pagamento
          </Typography>
          <IconButton
            onClick={handleClose}
            aria-label="Fechar"
            edge="end"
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
          <Box sx={{ mb: 2, mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              {isPayable ? 'Pagamento para' : 'Recebimento de'}:{' '}
              <strong>{entityName}</strong>
            </Typography>
          </Box>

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
