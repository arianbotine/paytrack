import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  FormControlLabel,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Alert,
  Typography,
  useMediaQuery,
  useTheme,
  Card,
  CardContent,
  Divider,
  Chip,
  Stack,
  alpha,
  CircularProgress,
  FormHelperText,
  IconButton,
} from '@mui/material';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import PayableIcon from '@mui/icons-material/AccountBalance';
import EventIcon from '@mui/icons-material/Event';
import MoneyIcon from '@mui/icons-material/AttachMoney';
import TagIcon from '@mui/icons-material/LocalOffer';
import CloseIcon from '@mui/icons-material/Close';
import { CurrencyField } from '../../../shared/components';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion, AnimatePresence } from 'framer-motion';
import {
  formatLocalDate,
  getNowLocalDatetimeInput,
} from '../../../shared/utils/dateUtils';
import { formatCurrency } from '../../../shared/utils/currencyUtils';
import { PAYMENT_METHODS, paymentSchema, getDefaultFormValues } from '../types';
import type { PaymentFormData } from '../types';
import type { ReceivableInstallment } from '../../receivables/types';
import type { PayableInstallment } from '../../payables/types';
import {
  usePayablePayments,
  useReceivablePayments,
} from '../hooks/usePayments';

interface QuickPaymentDialogProps {
  open: boolean;
  installment: ReceivableInstallment | PayableInstallment | null;
  type: 'RECEIVABLE' | 'PAYABLE';
  isSubmitting: boolean;
  onSubmit: (data: PaymentFormData) => void;
  onClose: () => void;
}

const QUICK_PAYMENT_METHOD_VALUES = [
  'PIX',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'CASH',
] as const;

const QUICK_PAYMENT_METHODS = QUICK_PAYMENT_METHOD_VALUES.map(value =>
  PAYMENT_METHODS.find(method => method.value === value)
).filter((method): method is (typeof PAYMENT_METHODS)[number] =>
  Boolean(method)
);

export const QuickPaymentDialog: React.FC<QuickPaymentDialogProps> = ({
  open,
  installment,
  type,
  isSubmitting,
  onSubmit,
  onClose,
}) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const amountRef = useRef<HTMLInputElement>(null);
  const methodManuallyChanged = useRef(false);
  const [autoFilledMethod, setAutoFilledMethod] = useState(false);

  const payableId =
    type === 'PAYABLE' && installment && 'payable' in installment
      ? installment.payable?.id
      : undefined;
  const receivableId =
    type === 'RECEIVABLE' && installment && 'receivable' in installment
      ? installment.receivable?.id
      : undefined;
  const {
    data: payablePayments = [],
    isLoading: isLoadingPayablePayments,
    isError: isPayablePaymentsError,
  } = usePayablePayments(open ? payableId : undefined);
  const {
    data: receivablePayments = [],
    isLoading: isLoadingReceivablePayments,
    isError: isReceivablePaymentsError,
  } = useReceivablePayments(open ? receivableId : undefined);
  const latestPaymentMethodValue =
    type === 'PAYABLE'
      ? payablePayments[0]?.paymentMethod
      : receivablePayments[0]?.paymentMethod;
  const latestPaymentMethod = PAYMENT_METHODS.find(
    method => method.value === latestPaymentMethodValue
  )?.value;
  const isLoadingPaymentHistory =
    type === 'PAYABLE' ? isLoadingPayablePayments : isLoadingReceivablePayments;
  const paymentHistoryError =
    type === 'PAYABLE' ? isPayablePaymentsError : isReceivablePaymentsError;

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: getDefaultFormValues(),
  });

  const amount = watch('amount');
  const adjustInstallmentAmount = watch('adjustInstallmentAmount') ?? false;

  useEffect(() => {
    if (open && !fullScreen && amountRef.current) {
      setTimeout(() => amountRef.current?.focus(), 100);
    }
  }, [open, fullScreen]);

  const installmentInfo = useMemo(() => {
    if (!installment) return null;

    const isReceivable = type === 'RECEIVABLE';
    const receivableInst = isReceivable
      ? (installment as ReceivableInstallment)
      : null;
    const payableInst = isReceivable
      ? null
      : (installment as PayableInstallment);

    const paidOrReceivedAmount = isReceivable
      ? receivableInst?.receivedAmount || 0
      : payableInst?.paidAmount || 0;

    return {
      installmentNumber: installment.installmentNumber,
      totalInstallments: installment.totalInstallments,
      amount: installment.amount,
      paidOrReceivedAmount,
      pendingAmount: (installment.amount || 0) - paidOrReceivedAmount,
      dueDate: installment.dueDate,
      status: installment.status,
      entityName: isReceivable
        ? receivableInst?.receivable?.customer?.name
        : payableInst?.payable?.vendor?.name,
    };
  }, [installment, type]);

  useEffect(() => {
    if (open && installment) {
      const defaultValues = getDefaultFormValues();
      const pendingAmount = installmentInfo?.pendingAmount || 0;

      methodManuallyChanged.current = false;
      setAutoFilledMethod(false);
      reset({
        ...defaultValues,
        amount: pendingAmount,
        [type === 'RECEIVABLE'
          ? 'receivableInstallmentId'
          : 'payableInstallmentId']: installment.id,
      });
    }
  }, [open, installment, type, reset, installmentInfo]);

  useEffect(() => {
    if (!open || !latestPaymentMethod || methodManuallyChanged.current) return;

    setValue('method', latestPaymentMethod, { shouldDirty: false });
    setAutoFilledMethod(true);
  }, [latestPaymentMethod, open, payableId, receivableId, setValue]);

  const handleClose = () => {
    reset();
    onClose();
  };

  const isOverdue = useMemo(() => {
    if (!installmentInfo) return false;

    // Extrair apenas a parte da data (YYYY-MM-DD) para comparação sem timezone
    const dueDateOnly = installmentInfo.dueDate.split('T')[0];
    const today = new Date();
    const todayOnly = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    // Vencido = data de vencimento é ANTES de hoje (comparação de strings YYYY-MM-DD)
    return dueDateOnly < todayOnly && installmentInfo.status === 'PENDING';
  }, [installmentInfo]);

  const hasAmountDifference = useMemo(() => {
    if (!installmentInfo || !amount || amount <= 0) return false;
    return Math.abs(amount - installmentInfo.pendingAmount) >= 0.01;
  }, [amount, installmentInfo]);

  const adjustedInstallmentTotal = useMemo(() => {
    if (!installmentInfo || !amount || amount <= 0) return 0;
    return (
      Math.round((installmentInfo.paidOrReceivedAmount + amount) * 100) / 100
    );
  }, [amount, installmentInfo]);

  useEffect(() => {
    if (!hasAmountDifference && adjustInstallmentAmount) {
      setValue('adjustInstallmentAmount', false, { shouldDirty: false });
    }
  }, [hasAmountDifference, adjustInstallmentAmount, setValue]);

  const isPartialPayment = useMemo(() => {
    if (!installmentInfo || !amount || amount <= 0) return false;
    return (
      !adjustInstallmentAmount && installmentInfo.pendingAmount - amount >= 0.01
    );
  }, [amount, installmentInfo, adjustInstallmentAmount]);

  if (!installmentInfo) return null;

  const isReceivable = type === 'RECEIVABLE';
  const buttonText = isReceivable
    ? 'Registrar Recebimento'
    : 'Registrar Pagamento';

  return (
    <AnimatePresence>
      {open && (
        <Dialog
          open={open}
          onClose={handleClose}
          maxWidth="sm"
          fullWidth
          fullScreen={fullScreen}
          PaperProps={
            {
              component: motion.div,
              initial: { opacity: 0, scale: 0.95, y: 20 },
              animate: { opacity: 1, scale: 1, y: 0 },
              exit: { opacity: 0, scale: 0.95, y: 20 },
              transition: { duration: 0.2 },
              sx: fullScreen
                ? { height: '100dvh', maxHeight: '100dvh' }
                : undefined,
            } as any
          }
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
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                minWidth={0}
              >
                {isReceivable ? (
                  <ReceivableIcon color="success" />
                ) : (
                  <PayableIcon color="error" />
                )}
                <Typography variant="h6" component="span" noWrap>
                  Registrar {isReceivable ? 'Recebimento' : 'Pagamento'}
                </Typography>
              </Stack>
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
              <Card
                sx={{
                  mb: { xs: 2, sm: 3 },
                  background: theme =>
                    `linear-gradient(135deg, ${alpha(
                      isReceivable
                        ? theme.palette.success.main
                        : theme.palette.primary.main,
                      0.05
                    )} 0%, ${alpha(
                      isReceivable
                        ? theme.palette.success.main
                        : theme.palette.primary.main,
                      0.02
                    )} 100%)`,
                  border: 1,
                  borderColor: isReceivable ? 'success.main' : 'primary.main',
                  borderRadius: 2,
                }}
              >
                <CardContent
                  sx={{
                    p: { xs: 1.5, sm: 2 },
                    '&:last-child': { pb: { xs: 1.5, sm: 2 } },
                  }}
                >
                  <Stack spacing={1.5}>
                    <Box
                      display="flex"
                      justifyContent="space-between"
                      alignItems="center"
                      gap={1}
                    >
                      <Box flex={1} minWidth={0}>
                        <Typography variant="caption" color="text.secondary">
                          {isReceivable ? 'Cliente' : 'Fornecedor'}
                        </Typography>
                        <Typography variant="subtitle1" fontWeight={600} noWrap>
                          {installmentInfo.entityName}
                        </Typography>
                      </Box>
                      <Chip
                        label={
                          installmentInfo.totalInstallments > 1
                            ? `${installmentInfo.installmentNumber}/${installmentInfo.totalInstallments}`
                            : 'Única'
                        }
                        size="small"
                        color={isReceivable ? 'success' : 'primary'}
                        variant="outlined"
                      />
                    </Box>

                    <Divider />

                    <Grid container spacing={1.5}>
                      <Grid item xs={6}>
                        <Stack
                          direction="row"
                          spacing={0.75}
                          alignItems="center"
                        >
                          <EventIcon fontSize="small" color="action" />
                          <Box minWidth={0}>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              display="block"
                            >
                              Vencimento
                            </Typography>
                            <Box
                              display="flex"
                              alignItems="center"
                              gap={0.5}
                              flexWrap="wrap"
                            >
                              <Typography
                                variant="body2"
                                fontWeight={500}
                                color="text.primary"
                              >
                                {formatLocalDate(installmentInfo.dueDate)}
                              </Typography>
                              {isOverdue && (
                                <Chip
                                  label="Vencido"
                                  size="small"
                                  color="error"
                                  sx={{ height: 20 }}
                                />
                              )}
                            </Box>
                          </Box>
                        </Stack>
                      </Grid>

                      <Grid item xs={6}>
                        <Stack
                          direction="row"
                          spacing={0.75}
                          alignItems="center"
                        >
                          <MoneyIcon fontSize="small" color="action" />
                          <Box minWidth={0}>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              display="block"
                            >
                              Valor Total
                            </Typography>
                            <Typography
                              variant="body2"
                              fontWeight={500}
                              sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCurrency(installmentInfo.amount)}
                            </Typography>
                          </Box>
                        </Stack>
                      </Grid>

                      <Grid item xs={6}>
                        <Stack
                          direction="row"
                          spacing={0.75}
                          alignItems="center"
                        >
                          <TagIcon fontSize="small" color="action" />
                          <Box minWidth={0}>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              display="block"
                            >
                              Valor Pendente
                            </Typography>
                            <Typography
                              variant="body2"
                              fontWeight={700}
                              color={
                                isReceivable ? 'success.main' : 'primary.main'
                              }
                              sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCurrency(installmentInfo.pendingAmount)}
                            </Typography>
                          </Box>
                        </Stack>
                      </Grid>
                    </Grid>
                  </Stack>
                </CardContent>
              </Card>

              {hasAmountDifference && adjustInstallmentAmount ? (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  O valor total da parcela será ajustado para{' '}
                  <strong>{formatCurrency(adjustedInstallmentTotal)}</strong> e
                  a parcela será marcada como quitada (PAGO).
                </Alert>
              ) : isPartialPayment ? (
                <Alert severity="info" sx={{ mb: 2 }}>
                  {isReceivable ? 'Recebimento' : 'Pagamento'} parcial
                  detectado. O status da parcela será atualizado para "PARCIAL".
                </Alert>
              ) : null}

              <Grid container spacing={2}>
                {paymentHistoryError && !isLoadingPaymentHistory && (
                  <Grid item xs={12}>
                    <Alert severity="warning" sx={{ py: 0.25 }}>
                      Não foi possível carregar o método do último pagamento.
                      Escolha o método manualmente.
                    </Alert>
                  </Grid>
                )}
                <Grid item xs={12}>
                  <Controller
                    name="amount"
                    control={control}
                    render={({ field }) => (
                      <CurrencyField
                        label="Valor"
                        fullWidth
                        required
                        value={field.value}
                        onChange={field.onChange}
                        error={!!errors.amount}
                        helperText={errors.amount?.message}
                        inputRef={amountRef}
                      />
                    )}
                  />
                </Grid>

                {hasAmountDifference && (
                  <Grid item xs={12}>
                    <Controller
                      name="adjustInstallmentAmount"
                      control={control}
                      render={({ field }) => (
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={Boolean(field.value)}
                              onChange={event =>
                                field.onChange(event.target.checked)
                              }
                            />
                          }
                          label={`Ajustar valor da parcela para ${formatCurrency(adjustedInstallmentTotal)} e quitar`}
                        />
                      )}
                    />
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', pl: 3.5, mt: -0.5 }}
                    >
                      O valor total da conta também será recalculado para
                      refletir o ajuste desta parcela.
                    </Typography>
                  </Grid>
                )}

                <Grid item xs={12} sm={6}>
                  <Controller
                    name="paymentDate"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label={
                          isReceivable
                            ? 'Data e Hora do Recebimento'
                            : 'Data e Hora do Pagamento'
                        }
                        type="datetime-local"
                        fullWidth
                        required
                        error={!!errors.paymentDate}
                        helperText={errors.paymentDate?.message}
                        InputLabelProps={{ shrink: true }}
                        inputProps={{
                          max: getNowLocalDatetimeInput(),
                        }}
                        sx={{
                          '& .MuiInputBase-root': {
                            minHeight: '54px',
                          },
                        }}
                      />
                    )}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <Controller
                    name="method"
                    control={control}
                    render={({ field }) => (
                      <Box>
                        <FormControl fullWidth required error={!!errors.method}>
                          <InputLabel>
                            {isReceivable
                              ? 'Forma de Recebimento'
                              : 'Forma de Pagamento'}
                          </InputLabel>
                          <Select
                            {...field}
                            label={
                              isReceivable
                                ? 'Forma de Recebimento'
                                : 'Forma de Pagamento'
                            }
                            onChange={event => {
                              methodManuallyChanged.current = true;
                              setAutoFilledMethod(false);
                              field.onChange(event);
                            }}
                          >
                            {PAYMENT_METHODS.map(method => (
                              <MenuItem key={method.value} value={method.value}>
                                {method.label}
                              </MenuItem>
                            ))}
                          </Select>
                          {errors.method ? (
                            <FormHelperText>
                              {errors.method.message}
                            </FormHelperText>
                          ) : autoFilledMethod ? (
                            <FormHelperText>
                              Preenchido com o método do último{' '}
                              {isReceivable ? 'recebimento' : 'pagamento'} desta
                              conta. Você pode alterá-lo.
                            </FormHelperText>
                          ) : null}
                        </FormControl>
                        <Stack
                          direction="row"
                          spacing={0.75}
                          flexWrap="wrap"
                          useFlexGap
                          sx={{ mt: 1 }}
                        >
                          {QUICK_PAYMENT_METHODS.map(method => {
                            const selected = field.value === method.value;
                            return (
                              <Chip
                                key={method.value}
                                label={method.label}
                                size="small"
                                clickable
                                color={
                                  selected
                                    ? isReceivable
                                      ? 'success'
                                      : 'primary'
                                    : 'default'
                                }
                                variant={selected ? 'filled' : 'outlined'}
                                onClick={() => {
                                  methodManuallyChanged.current = true;
                                  setAutoFilledMethod(false);
                                  field.onChange(method.value);
                                }}
                                sx={{ minHeight: 34 }}
                              />
                            );
                          })}
                        </Stack>
                      </Box>
                    )}
                  />
                </Grid>

                <Grid item xs={12}>
                  <Controller
                    name="reference"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Referência (Opcional)"
                        fullWidth
                        placeholder="Número do documento, comprovante, etc."
                      />
                    )}
                  />
                </Grid>

                <Grid item xs={12}>
                  <Controller
                    name="notes"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Observações (Opcional)"
                        fullWidth
                        multiline
                        rows={3}
                        placeholder={
                          isReceivable
                            ? 'Informações adicionais sobre o recebimento...'
                            : 'Informações adicionais sobre o pagamento...'
                        }
                      />
                    )}
                  />
                </Grid>
              </Grid>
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
                  : { px: 3, pb: 2 }
              }
            >
              <Button onClick={handleClose} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                color={isReceivable ? 'success' : 'primary'}
                disabled={isSubmitting}
                startIcon={isSubmitting ? <CircularProgress size={16} /> : null}
              >
                {buttonText}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </AnimatePresence>
  );
};
