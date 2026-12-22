import { useMemo, useEffect } from 'react';
import {
  Paper,
  Collapse,
  Grid,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Typography,
  Alert,
  Stack,
  Chip,
  Button,
  ButtonBase,
  Box,
  FormHelperText,
  Switch,
  FormControlLabel,
} from '@mui/material';
import PaymentIcon from '@mui/icons-material/Payment';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ScheduleIcon from '@mui/icons-material/Schedule';
import {
  Controller,
  Control,
  FieldValues,
  UseFormWatch,
  useController,
} from 'react-hook-form';
import { PAYMENT_METHODS } from '../../features/payments/types';
import { formatCurrency } from '../utils/currencyUtils';
import { getTodayLocalInput } from '../utils/dateUtils';

interface InstallmentPreview {
  number: number;
  dueDate: string;
  amount: number;
}

interface InlinePaymentFormProps<TFieldValues extends FieldValues = any> {
  control: Control<TFieldValues>;
  watch: UseFormWatch<TFieldValues>;
  errors: any;
  installmentPreview: InstallmentPreview[];
  accountType: 'payable' | 'receivable';
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
}

const QUICK_METHODS = [
  { value: 'PIX', label: 'PIX' },
  { value: 'BOLETO', label: 'Boleto' },
  { value: 'BANK_TRANSFER', label: 'Transferência' },
] as const;

export const InlinePaymentForm = <TFieldValues extends FieldValues = any>({
  control: rawControl,
  watch: rawWatch,
  errors,
  installmentPreview,
  accountType,
  enabled,
  onEnabledChange,
}: InlinePaymentFormProps<TFieldValues>) => {
  const control = rawControl as Control<any>;
  const watch = rawWatch as UseFormWatch<any>;

  const { field: installmentNumbersField } = useController({
    name: 'payment.installmentNumbers',
    control,
    defaultValue: [],
  });

  const { field: paymentDateField } = useController({
    name: 'payment.paymentDate',
    control,
    defaultValue: getTodayLocalInput(),
  });

  const { field: paymentMethodField } = useController({
    name: 'payment.paymentMethod',
    control,
    defaultValue: '',
  });

  const installmentNumbers = watch('payment.installmentNumbers');
  const selectedInstallmentNumbers: number[] = useMemo(
    () => (Array.isArray(installmentNumbers) ? installmentNumbers : []),
    [installmentNumbers]
  );
  const paymentDate: string = watch('payment.paymentDate') || '';
  const paymentMethod: string = watch('payment.paymentMethod') || '';

  const today = getTodayLocalInput();

  const totalPaymentAmount = useMemo(() => {
    if (!selectedInstallmentNumbers.length || !installmentPreview.length) {
      return 0;
    }
    return selectedInstallmentNumbers.reduce((sum: number, num: number) => {
      const installment = installmentPreview.find(p => p.number === num);
      return sum + (installment?.amount || 0);
    }, 0);
  }, [installmentPreview, selectedInstallmentNumbers]);

  const isValidPaymentDate = useMemo(() => {
    if (!paymentDate) return true;
    if (/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      return paymentDate <= today;
    }
    const selected = new Date(paymentDate);
    return !Number.isNaN(selected.getTime()) && selected <= new Date();
  }, [paymentDate, today]);

  useEffect(() => {
    if (!enabled) return;
    if (
      installmentPreview.length > 0 &&
      selectedInstallmentNumbers.length === 0
    ) {
      installmentNumbersField.onChange([installmentPreview[0].number]);
    }
    if (!paymentDate) {
      paymentDateField.onChange(today);
    }
  }, [
    enabled,
    installmentPreview,
    selectedInstallmentNumbers.length,
    installmentNumbersField,
    paymentDate,
    paymentDateField,
    today,
  ]);

  const toggleInstallment = (fieldValue: number[], number: number) => {
    const isIncluded = fieldValue.includes(number);
    if (isIncluded) {
      return fieldValue.filter((n: number) => n !== number);
    }
    return [...fieldValue, number].sort((a: number, b: number) => a - b);
  };

  const allSelected =
    installmentPreview.length > 0 &&
    selectedInstallmentNumbers.length === installmentPreview.length;

  const handleToggleAllInstallments = () => {
    if (allSelected) {
      installmentNumbersField.onChange([]);
    } else {
      installmentNumbersField.onChange(
        installmentPreview.map(item => item.number)
      );
    }
  };

  const handleSwitchChange = (checked: boolean) => {
    onEnabledChange(checked);
    if (checked) {
      if (
        installmentPreview.length > 0 &&
        selectedInstallmentNumbers.length === 0
      ) {
        installmentNumbersField.onChange([installmentPreview[0].number]);
      }
      if (!paymentDate) {
        paymentDateField.onChange(today);
      }
    } else {
      installmentNumbersField.onChange([]);
      paymentMethodField.onChange('');
    }
  };

  const labels = {
    payable: {
      title: 'Já foi pago agora?',
      installmentLabel: 'Selecione as parcelas pagas',
      totalLabel: 'Valor total do pagamento',
      dateLabel: 'Data do pagamento',
      methodLabel: 'Método de Pagamento',
      notesPlaceholder: 'Informações adicionais sobre o pagamento...',
      futureDateError: 'Data do pagamento não pode ser futura',
      afterStatusLabel: 'Status após o pagamento:',
      fullOnlyNote:
        'A baixa na criação aceita apenas parcelas integrais. Para pagamentos parciais, salve a conta e registre a baixa depois.',
      successMessage: 'parcela(s) ficarão pagas',
      pendingMessage: 'parcela(s) permanecerão pendentes',
    },
    receivable: {
      title: 'Já foi recebido agora?',
      installmentLabel: 'Selecione as parcelas recebidas',
      totalLabel: 'Valor total do recebimento',
      dateLabel: 'Data do recebimento',
      methodLabel: 'Método de Recebimento',
      notesPlaceholder: 'Informações adicionais sobre o recebimento...',
      futureDateError: 'Data do recebimento não pode ser futura',
      afterStatusLabel: 'Status após o recebimento:',
      fullOnlyNote:
        'A baixa na criação aceita apenas parcelas integrais. Para recebimentos parciais, salve a conta e registre a baixa depois.',
      successMessage: 'parcela(s) ficarão recebidas',
      pendingMessage: 'parcela(s) permanecerão pendentes',
    },
  };

  const currentLabels = labels[accountType];
  const paidCount = selectedInstallmentNumbers.length;
  const pendingCount = Math.max(0, installmentPreview.length - paidCount);
  const methodLabelId = `inline-payment-method-label-${accountType}`;

  return (
    <Paper
      elevation={0}
      sx={{
        border: 1,
        borderColor: enabled ? 'primary.main' : 'divider',
        borderRadius: 2,
        overflow: 'hidden',
        transition: 'border-color 0.2s ease',
      }}
    >
      <Box
        sx={{
          px: { xs: 1.5, sm: 2 },
          py: 0.75,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          bgcolor: enabled ? 'action.hover' : 'transparent',
        }}
      >
        <FormControlLabel
          sx={{ m: 0, flexGrow: 1, minHeight: 40 }}
          control={
            <Switch
              size="small"
              checked={enabled}
              onChange={e => handleSwitchChange(e.target.checked)}
              inputProps={{ 'aria-label': currentLabels.title }}
            />
          }
          label={
            <Stack direction="row" spacing={1} alignItems="center">
              <PaymentIcon
                fontSize="small"
                color={enabled ? 'primary' : 'action'}
              />
              <Typography variant="body2" fontWeight={600}>
                {currentLabels.title}
              </Typography>
            </Stack>
          }
        />
      </Box>

      <Collapse in={enabled} unmountOnExit={false}>
        <Box
          sx={{
            p: { xs: 1.5, sm: 2.5 },
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
          <Stack spacing={{ xs: 2, sm: 2.5 }}>
            <Alert severity="info" sx={{ py: 0.5 }}>
              {currentLabels.fullOnlyNote}
            </Alert>

            {installmentPreview.length === 0 ? (
              <Alert severity="warning">
                Informe o valor acima para selecionar as parcelas da baixa.
              </Alert>
            ) : (
              <Box>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  flexWrap="wrap"
                  gap={1}
                  sx={{ mb: 1 }}
                >
                  <Typography variant="subtitle2" color="text.secondary">
                    {currentLabels.installmentLabel}
                  </Typography>
                  {installmentPreview.length > 1 && (
                    <Button
                      size="small"
                      variant="text"
                      onClick={handleToggleAllInstallments}
                      sx={{ minHeight: 36 }}
                    >
                      {allSelected ? 'Desmarcar todas' : 'Selecionar todas'}
                    </Button>
                  )}
                </Stack>

                {selectedInstallmentNumbers.length === 0 && (
                  <Alert severity="warning" sx={{ mb: 1.5 }}>
                    Selecione pelo menos uma parcela para registrar a baixa.
                  </Alert>
                )}

                <Grid container spacing={1}>
                  {installmentPreview.map(preview => {
                    const isSelected = selectedInstallmentNumbers.includes(
                      preview.number
                    );
                    return (
                      <Grid item xs={6} sm={4} md={3} key={preview.number}>
                        <Controller
                          name="payment.installmentNumbers"
                          control={control}
                          defaultValue={[]}
                          render={({ field }) => (
                            <ButtonBase
                              role="checkbox"
                              aria-checked={isSelected}
                              aria-label={`Parcela ${preview.number} de ${installmentPreview.length}, ${formatCurrency(preview.amount)}`}
                              onClick={() =>
                                field.onChange(
                                  toggleInstallment(
                                    Array.isArray(field.value)
                                      ? field.value
                                      : [],
                                    preview.number
                                  )
                                )
                              }
                              sx={{
                                width: '100%',
                                minHeight: 44,
                                p: 1.25,
                                borderRadius: 1,
                                cursor: 'pointer',
                                border: 2,
                                borderColor: isSelected
                                  ? 'primary.main'
                                  : 'divider',
                                bgcolor: isSelected
                                  ? 'primary.lighter'
                                  : 'background.paper',
                                transition:
                                  'border-color 0.2s, background-color 0.2s',
                                '&:hover': {
                                  borderColor: 'primary.main',
                                  bgcolor: isSelected
                                    ? 'primary.lighter'
                                    : 'action.hover',
                                },
                                '&.Mui-focusVisible': {
                                  outline: '2px solid',
                                  outlineColor: 'primary.main',
                                  outlineOffset: 2,
                                },
                              }}
                            >
                              <Stack spacing={0.5} alignItems="center">
                                <Stack
                                  direction="row"
                                  spacing={0.5}
                                  alignItems="center"
                                >
                                  {isSelected && (
                                    <CheckCircleIcon
                                      fontSize="small"
                                      color="primary"
                                    />
                                  )}
                                  <Chip
                                    label={
                                      installmentPreview.length === 1
                                        ? 'Única'
                                        : `${preview.number}/${installmentPreview.length}`
                                    }
                                    size="small"
                                    color={isSelected ? 'primary' : 'default'}
                                  />
                                </Stack>
                                <Typography
                                  variant="body2"
                                  fontWeight={isSelected ? 600 : 400}
                                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                                >
                                  {formatCurrency(preview.amount)}
                                </Typography>
                              </Stack>
                            </ButtonBase>
                          )}
                        />
                      </Grid>
                    );
                  })}
                </Grid>
                {errors?.payment?.message && (
                  <FormHelperText error sx={{ mt: 1 }}>
                    {errors.payment.message}
                  </FormHelperText>
                )}
              </Box>
            )}

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mb: 1 }}
              >
                Atalhos de método
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {QUICK_METHODS.map(quick => {
                  const isActive = paymentMethod === quick.value;
                  return (
                    <Chip
                      key={quick.value}
                      label={quick.label}
                      clickable
                      color={isActive ? 'primary' : 'default'}
                      variant={isActive ? 'filled' : 'outlined'}
                      onClick={() => paymentMethodField.onChange(quick.value)}
                      sx={{ minHeight: 44, px: 0.5 }}
                    />
                  );
                })}
              </Stack>
            </Box>

            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Controller
                  name="payment.paymentDate"
                  control={control}
                  defaultValue={today}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      size="small"
                      fullWidth
                      label={currentLabels.dateLabel}
                      type="date"
                      error={
                        !!errors?.payment?.paymentDate || !isValidPaymentDate
                      }
                      helperText={
                        errors?.payment?.paymentDate?.message ||
                        (!isValidPaymentDate
                          ? currentLabels.futureDateError
                          : undefined)
                      }
                      InputLabelProps={{
                        shrink: true,
                      }}
                      inputProps={{
                        max: today,
                      }}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} md={6}>
                <Controller
                  name="payment.paymentMethod"
                  control={control}
                  defaultValue=""
                  render={({ field }) => (
                    <FormControl
                      fullWidth
                      size="small"
                      error={!!errors?.payment?.paymentMethod}
                    >
                      <InputLabel id={methodLabelId}>
                        {currentLabels.methodLabel}
                      </InputLabel>
                      <Select
                        {...field}
                        labelId={methodLabelId}
                        label={currentLabels.methodLabel}
                      >
                        {PAYMENT_METHODS.map(method => (
                          <MenuItem key={method.value} value={method.value}>
                            {method.label}
                          </MenuItem>
                        ))}
                      </Select>
                      {errors?.payment?.paymentMethod && (
                        <FormHelperText>
                          {errors.payment.paymentMethod.message}
                        </FormHelperText>
                      )}
                    </FormControl>
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="payment.reference"
                  control={control}
                  defaultValue=""
                  render={({ field }) => (
                    <TextField
                      {...field}
                      size="small"
                      fullWidth
                      label="Referência ou comprovante"
                      placeholder="Número do comprovante, PIX, etc."
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12}>
                <Controller
                  name="payment.notes"
                  control={control}
                  defaultValue=""
                  render={({ field }) => (
                    <TextField
                      {...field}
                      size="small"
                      fullWidth
                      label="Observações da baixa"
                      multiline
                      rows={2}
                      placeholder={currentLabels.notesPlaceholder}
                    />
                  )}
                />
              </Grid>
            </Grid>

            {selectedInstallmentNumbers.length > 0 && (
              <Alert
                severity="success"
                icon={<CheckCircleIcon />}
                sx={{
                  bgcolor: 'success.lighter',
                  '& .MuiAlert-icon': {
                    color: 'success.main',
                  },
                }}
              >
                <Stack spacing={1}>
                  <Typography
                    variant="subtitle2"
                    fontWeight={600}
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {currentLabels.totalLabel}:{' '}
                    {formatCurrency(totalPaymentAmount)}
                  </Typography>
                  <Stack direction="row" spacing={3} flexWrap="wrap">
                    {paidCount > 0 && (
                      <Typography
                        variant="body2"
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                        }}
                      >
                        <CheckCircleIcon
                          fontSize="small"
                          color="success"
                          aria-hidden="true"
                        />
                        {paidCount} {currentLabels.successMessage}
                      </Typography>
                    )}
                    {pendingCount > 0 && (
                      <Typography
                        variant="body2"
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 0.5,
                        }}
                      >
                        <ScheduleIcon
                          fontSize="small"
                          color="action"
                          aria-hidden="true"
                        />
                        {pendingCount} {currentLabels.pendingMessage}
                      </Typography>
                    )}
                  </Stack>

                  {installmentPreview.length <= 12 && (
                    <Box sx={{ mt: 1 }}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        gutterBottom
                      >
                        {currentLabels.afterStatusLabel}
                      </Typography>
                      <Grid container spacing={0.5} sx={{ mt: 0.5 }}>
                        {installmentPreview.map(preview => {
                          const willBePaid =
                            selectedInstallmentNumbers.includes(preview.number);
                          return (
                            <Grid item xs={3} sm={2} key={preview.number}>
                              <Chip
                                size="small"
                                label={`#${preview.number}`}
                                color={willBePaid ? 'success' : 'default'}
                                sx={{
                                  width: '100%',
                                  fontWeight: willBePaid ? 600 : 400,
                                }}
                              />
                            </Grid>
                          );
                        })}
                      </Grid>
                    </Box>
                  )}
                </Stack>
              </Alert>
            )}
          </Stack>
        </Box>
      </Collapse>
    </Paper>
  );
};
