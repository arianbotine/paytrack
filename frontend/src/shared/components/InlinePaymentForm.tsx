import { useMemo, useState, useEffect } from 'react';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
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
  ButtonBase,
  Box,
  FormHelperText,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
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
import { getNowLocalDatetimeInput } from '../utils/dateUtils';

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
  onValidationChange?: (isValid: boolean) => void;
}

export const InlinePaymentForm = <TFieldValues extends FieldValues = any>({
  control: rawControl,
  watch: rawWatch,
  errors,
  installmentPreview,
  accountType,
  onValidationChange,
}: InlinePaymentFormProps<TFieldValues>) => {
  const control = rawControl as Control<any>;
  const watch = rawWatch as UseFormWatch<any>;
  const [expanded, setExpanded] = useState(false);

  const { field: installmentNumbersField } = useController({
    name: 'payment.installmentNumbers',
    control,
    defaultValue: [],
  });

  const installmentNumbers = watch('payment.installmentNumbers');
  const selectedInstallmentNumbers = useMemo(
    () => installmentNumbers || [],
    [installmentNumbers]
  );
  const paymentDate = watch('payment.paymentDate');

  // Calcular valor total baseado nas parcelas selecionadas
  const totalPaymentAmount = useMemo(() => {
    if (!selectedInstallmentNumbers.length || !installmentPreview.length) {
      return 0;
    }
    return selectedInstallmentNumbers.reduce((sum: number, num: number) => {
      const installment = installmentPreview.find(p => p.number === num);
      return sum + (installment?.amount || 0);
    }, 0);
  }, [installmentPreview, selectedInstallmentNumbers]);

  // Validar se data é hoje ou anterior
  const isValidPaymentDate = useMemo(() => {
    if (!paymentDate) return true;
    const selected = new Date(paymentDate);
    const now = new Date();
    return selected <= now;
  }, [paymentDate]);

  // Função auxiliar para toggle de parcelas
  const toggleInstallment = (fieldValue: number[], number: number) => {
    const isIncluded = fieldValue.includes(number);
    if (isIncluded) {
      return fieldValue.filter((n: number) => n !== number);
    } else {
      return [...fieldValue, number].sort((a: number, b: number) => a - b);
    }
  };

  // Labels contextuais
  const labels = {
    payable: {
      title: 'Registrar Pagamento Agora?',
      installmentLabel: 'Selecione as parcelas a pagar',
      totalLabel: 'Valor total do pagamento',
      dateLabel: 'Data do pagamento',
      methodLabel: 'Método de Pagamento',
      notesPlaceholder: 'Informações adicionais sobre o pagamento...',
      futureDateError: 'Data do pagamento não pode ser futura',
      afterStatusLabel: 'Status após o pagamento:',
      emptyInfo:
        'Selecione as parcelas que deseja pagar agora. Você só pode pagar parcelas completas (não é permitido pagamento parcial durante a criação).',
      successMessage: 'parcelas ficarão pagas',
      pendingMessage: 'parcelas permanecerão pendentes',
    },
    receivable: {
      title: 'Registrar Recebimento Agora?',
      installmentLabel: 'Selecione as parcelas a receber',
      totalLabel: 'Valor total do recebimento',
      dateLabel: 'Data do recebimento',
      methodLabel: 'Método de Recebimento',
      notesPlaceholder: 'Informações adicionais sobre o recebimento...',
      futureDateError: 'Data do recebimento não pode ser futura',
      afterStatusLabel: 'Status após o recebimento:',
      emptyInfo:
        'Selecione as parcelas que deseja receber agora. Você só pode receber parcelas completas (não é permitido recebimento parcial durante a criação).',
      successMessage: 'parcelas ficarão recebidas',
      pendingMessage: 'parcelas permanecerão pendentes',
    },
  };

  const currentLabels = labels[accountType];

  // Contadores de status
  const paidCount = selectedInstallmentNumbers.length;
  const pendingCount = installmentPreview.length - paidCount;

  // Desabilitar campos se expandido mas nenhuma parcela selecionada
  const paymentFieldsDisabled =
    expanded && selectedInstallmentNumbers.length === 0;

  // Notificar validação para o componente pai
  useEffect(() => {
    if (onValidationChange) {
      const isValid = !expanded || selectedInstallmentNumbers.length > 0;
      onValidationChange(isValid);
    }
  }, [expanded, selectedInstallmentNumbers, onValidationChange]);

  const handleAccordionChange = (
    _: React.SyntheticEvent,
    isExpanded: boolean
  ) => {
    setExpanded(isExpanded);
    if (
      isExpanded &&
      installmentPreview.length === 1 &&
      selectedInstallmentNumbers.length === 0
    ) {
      installmentNumbersField.onChange([installmentPreview[0].number]);
    }
  };

  return (
    <Accordion
      expanded={expanded}
      onChange={handleAccordionChange}
      elevation={0}
      sx={{
        border: 1,
        borderColor: 'divider',
        borderRadius: 2,
        '&:before': { display: 'none' },
        '&.Mui-expanded': {
          borderColor: 'primary.main',
        },
      }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        sx={{
          px: { xs: 1.5, sm: 2 },
          '&:hover': {
            bgcolor: 'action.hover',
          },
        }}
      >
        <Stack direction="row" spacing={{ xs: 1, sm: 2 }} alignItems="center">
          <PaymentIcon color="primary" />
          <Typography fontWeight={600}>{currentLabels.title}</Typography>
          <Chip label="Opcional" size="small" variant="outlined" />
        </Stack>
      </AccordionSummary>

      <AccordionDetails sx={{ p: { xs: 1.5, sm: 3 } }}>
        <Stack spacing={{ xs: 2, sm: 3 }}>
          {/* Alerta se expandido mas nenhuma parcela selecionada */}
          {expanded && selectedInstallmentNumbers.length === 0 && (
            <Alert severity="warning">
              Selecione pelo menos uma parcela para registrar o{' '}
              {accountType === 'payable' ? 'pagamento' : 'recebimento'}.
            </Alert>
          )}

          {/* Grid de seleção de parcelas */}
          {installmentPreview.length > 0 && (
            <Box>
              <Typography
                variant="subtitle2"
                color="text.secondary"
                gutterBottom
              >
                {currentLabels.installmentLabel}
              </Typography>
              <Grid container spacing={1} sx={{ mt: 0.5 }}>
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
                                  field.value || [],
                                  preview.number
                                )
                              )
                            }
                            sx={{
                              width: '100%',
                              p: 1.5,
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

          {/* Campos do formulário de pagamento */}
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <Controller
                name="payment.paymentDate"
                control={control}
                defaultValue={getNowLocalDatetimeInput()}
                render={({ field }) => (
                  <TextField
                    {...field}
                    fullWidth
                    label={`${currentLabels.dateLabel}${selectedInstallmentNumbers.length === 0 ? ' (opcional)' : ''}`}
                    type="datetime-local"
                    required={selectedInstallmentNumbers.length > 0}
                    disabled={paymentFieldsDisabled}
                    error={
                      !!errors?.payment?.paymentDate || !isValidPaymentDate
                    }
                    helperText={
                      errors?.payment?.paymentDate?.message ||
                      (!isValidPaymentDate && currentLabels.futureDateError)
                    }
                    InputLabelProps={{
                      shrink: true,
                    }}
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

            <Grid item xs={12} md={6}>
              <Controller
                name="payment.paymentMethod"
                control={control}
                defaultValue=""
                render={({ field }) => (
                  <FormControl
                    fullWidth
                    error={!!errors?.payment?.paymentMethod}
                    required={selectedInstallmentNumbers.length > 0}
                    disabled={paymentFieldsDisabled}
                  >
                    <InputLabel>
                      {currentLabels.methodLabel}
                      {selectedInstallmentNumbers.length === 0 && ' (opcional)'}
                    </InputLabel>
                    <Select
                      {...field}
                      label={`${currentLabels.methodLabel}${selectedInstallmentNumbers.length === 0 ? ' (opcional)' : ''}`}
                      disabled={paymentFieldsDisabled}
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
                    fullWidth
                    label="Referência/Comprovante (opcional)"
                    placeholder="Número do comprovante, PIX, etc."
                    disabled={paymentFieldsDisabled}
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
                    fullWidth
                    label="Observações (opcional)"
                    multiline
                    rows={2}
                    placeholder={currentLabels.notesPlaceholder}
                    disabled={paymentFieldsDisabled}
                  />
                )}
              />
            </Grid>
          </Grid>

          {/* Preview do impacto nas parcelas */}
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
                  <Box sx={{ mt: 1.5 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      gutterBottom
                    >
                      {currentLabels.afterStatusLabel}
                    </Typography>
                    <Grid container spacing={0.5} sx={{ mt: 0.5 }}>
                      {installmentPreview.map(preview => {
                        const willBePaid = selectedInstallmentNumbers.includes(
                          preview.number
                        );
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

          {selectedInstallmentNumbers.length === 0 && !expanded && (
            <Alert severity="info">{currentLabels.emptyInfo}</Alert>
          )}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
};
