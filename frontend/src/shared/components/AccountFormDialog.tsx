import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Grid,
  Autocomplete,
  InputAdornment,
  Alert,
  useMediaQuery,
  useTheme,
  FormControlLabel,
  Switch,
  Typography,
  Paper,
  Stack,
  Divider,
  IconButton,
  Tooltip,
  CircularProgress,
} from '@mui/material';
import { createFilterOptions } from '@mui/material/Autocomplete';
import CalendarToday from '@mui/icons-material/CalendarToday';
import AttachMoney from '@mui/icons-material/AttachMoney';
import Numbers from '@mui/icons-material/Numbers';
import SwapHoriz from '@mui/icons-material/SwapHoriz';
import AddIcon from '@mui/icons-material/Add';
import ContentCopy from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatCurrency } from '../utils/currencyUtils';
import { getTodayLocalInput } from '../utils/dateUtils';
import { ConfirmDialog } from './ConfirmDialog';
import { QuickCreateCounterparty } from './QuickCreateCounterparty';
import {
  generateInstallmentDueDates,
  calculateInstallmentAmounts,
} from '../utils/installmentUtils';
import { createPaymentOnAccountSchema } from '../schemas/accountSchemas';
import { CurrencyField } from './CurrencyField';
import { QuickCreateCategory } from './QuickCreateCategory';
import { QuickCreateTag } from './QuickCreateTag';
import { InlinePaymentForm } from './InlinePaymentForm';

export interface AccountFormCounterparty {
  id: string;
  name: string;
}

export interface AccountFormCategory {
  id: string;
  name: string;
  color?: string;
}

export interface AccountFormTag {
  id: string;
  name: string;
  color?: string;
}

export interface EditableAccountData {
  amount: number;
  settledAmount: number;
  status: string;
  totalInstallments: number;
  nextUnpaidDueDate: string | null;
  counterpartyId: string;
  categoryId?: string;
  tagIds: string[];
  notes?: string;
}

export interface AccountFormPayload {
  amount: number;
  firstDueDate: string;
  counterpartyId: string;
  categoryId?: string;
  tagIds?: string[];
  notes?: string;
  installmentCount?: number;
  dueDates?: string[];
  payment?: {
    installmentNumbers?: number[];
    paymentDate?: string;
    paymentMethod?:
      | 'CASH'
      | 'CREDIT_CARD'
      | 'DEBIT_CARD'
      | 'BANK_TRANSFER'
      | 'PIX'
      | 'BOLETO'
      | 'CHECK'
      | 'ACCOUNT_DEBIT'
      | 'ACCOUNT_CREDIT'
      | 'OTHER';
    reference?: string;
    notes?: string;
  };
}

interface LatestAccountQueryResult {
  data?: { categoryId?: string | null } | null;
  isFetching: boolean;
}

interface LatestCategoryAccountQueryResult {
  data?: { tagIds?: string[]; amount?: number | null } | null;
  isFetching: boolean;
  isError: boolean;
}

export interface DuplicateAccountData {
  amount: number;
  firstDueDate: string;
  counterpartyId: string;
  categoryId?: string | null;
  tagIds: string[];
  notes?: string | null;
  installmentCount: number;
}

interface AccountFormDialogProps {
  mode: 'payable' | 'receivable';
  open: boolean;
  account: EditableAccountData | null;
  initialDuplicateData?: DuplicateAccountData | null;
  canCreateCounterparty?: boolean;
  counterparties: AccountFormCounterparty[];
  categories: AccountFormCategory[];
  tags: AccountFormTag[];
  isSubmitting: boolean;
  useLatestAccount: (
    counterpartyId: string | undefined,
    enabled: boolean
  ) => LatestAccountQueryResult;
  useLatestByCategory: (
    counterpartyId: string | undefined,
    categoryId: string | undefined,
    enabled: boolean
  ) => LatestCategoryAccountQueryResult;
  onSubmit: (data: AccountFormPayload, isEditing: boolean) => void;
  onClose: () => void;
}

const filterCounterpartiesFromStart =
  createFilterOptions<AccountFormCounterparty>({
    matchFrom: 'start',
    ignoreAccents: true,
  });

const CategoryLoadingIcon = ({ className }: { className?: string }) => (
  <CircularProgress
    className={className}
    size={18}
    aria-label="Carregando categoria"
  />
);

const getGridSize = (installmentCount = 1) => {
  if (installmentCount <= 3) return { xs: 12, sm: 12, md: 12 };
  if (installmentCount <= 6) return { xs: 12, sm: 6, md: 6 };
  return { xs: 12, sm: 6, md: 4 };
};

const getBorderColor = (index: number, totalLength: number) => {
  if (index === 0) return 'primary.main';
  if (index === totalLength - 1) return 'success.main';
  return 'divider';
};

const getHoverBorderColor = (index: number, totalLength: number) => {
  if (index === 0) return 'primary.dark';
  if (index === totalLength - 1) return 'success.dark';
  return 'primary.light';
};

const getChipColor = (index: number, totalLength: number) => {
  if (index === 0) return 'primary' as const;
  if (index === totalLength - 1) return 'success' as const;
  return 'default' as const;
};

const MODE_COPY = {
  payable: {
    dialogKey: 'payable-dialog',
    editTitle: 'Editar Conta a Pagar',
    createTitle: 'Nova Conta a Pagar',
    counterpartyLabel: 'Fornecedor',
    counterpartyLower: 'fornecedor',
    counterpartyRequired: 'Fornecedor é obrigatório',
    settlementPlural: 'pagamentos',
    settlementButton: 'Ver Pagamentos',
    installmentToggleLabel: 'Parcelar pagamento',
    actionLabel: 'pagamento' as const,
    categoryType: 'PAYABLE' as const,
  },
  receivable: {
    dialogKey: 'receivable-dialog',
    editTitle: 'Editar Conta a Receber',
    createTitle: 'Nova Conta a Receber',
    counterpartyLabel: 'Cliente',
    counterpartyLower: 'cliente',
    counterpartyRequired: 'Cliente é obrigatório',
    settlementPlural: 'recebimentos',
    settlementButton: 'Ver Recebimentos',
    installmentToggleLabel: 'Parcelar recebimento',
    actionLabel: 'recebimento' as const,
    categoryType: 'RECEIVABLE' as const,
  },
};

function getDefaultAccountValues(): AccountFormPayload {
  return {
    amount: 0,
    firstDueDate: getTodayLocalInput(),
    counterpartyId: '',
    categoryId: '',
    tagIds: [],
    notes: '',
    installmentCount: 1,
  };
}

export const AccountFormDialog: React.FC<AccountFormDialogProps> = ({
  mode,
  open,
  account,
  initialDuplicateData = null,
  canCreateCounterparty = true,
  counterparties,
  categories,
  tags,
  isSubmitting,
  useLatestAccount,
  useLatestByCategory,
  onSubmit,
  onClose,
}) => {
  const copy = MODE_COPY[mode];
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const isEditing = !!account;
  const hasRecordedSettlements =
    !!account && (account.settledAmount > 0 || account.status !== 'PENDING');

  const [paymentFormValid, setPaymentFormValid] = useState(true);
  const [isInstallment, setIsInstallment] = useState(false);
  const [userInputValue, setUserInputValue] = useState<number | null>(null);
  const [userInputMode, setUserInputMode] = useState<
    'total' | 'perInstallment'
  >('total');
  const [quickCategoryOpen, setQuickCategoryOpen] = useState(false);
  const [quickTagOpen, setQuickTagOpen] = useState(false);
  const [quickCounterpartyOpen, setQuickCounterpartyOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [counterpartySearchValue, setCounterpartySearchValue] = useState('');
  const [copiedTagSourceKey, setCopiedTagSourceKey] = useState<string | null>(
    null
  );
  const [copiedAmountSourceKey, setCopiedAmountSourceKey] = useState<
    string | null
  >(null);
  const [categoryManuallyChanged, setCategoryManuallyChanged] = useState(false);
  const [categoryAutoApplied, setCategoryAutoApplied] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        amount: z.coerce.number().positive('Valor deve ser positivo'),
        firstDueDate: z.string().min(1, 'Data de vencimento é obrigatória'),
        counterpartyId: z.string().min(1, copy.counterpartyRequired),
        categoryId: z.string().optional(),
        tagIds: z.array(z.string()).optional(),
        notes: z.string().optional(),
        installmentCount: z.coerce.number().int().min(1).max(120).optional(),
        dueDates: z.array(z.string()).optional(),
        payment: createPaymentOnAccountSchema(copy.actionLabel).optional(),
      }),
    [copy.actionLabel, copy.counterpartyRequired]
  );

  useEffect(() => {
    if (!open) setCounterpartySearchValue('');
  }, [open]);

  const {
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<AccountFormPayload>({
    resolver: zodResolver(schema),
    defaultValues: getDefaultAccountValues(),
  });

  const installmentCount = watch('installmentCount');
  const amount = watch('amount');
  const firstDueDate = watch('firstDueDate');
  const counterpartyId = watch('counterpartyId');
  const selectedCategoryId = watch('categoryId');

  const { data: latestAccount, isFetching: isFetchingLatestAccount } =
    useLatestAccount(counterpartyId, open && !isEditing);
  const {
    data: latestCategoryAccount,
    isFetching: isFetchingLatestTags,
    isError: hasLatestTagsError,
  } = useLatestByCategory(
    counterpartyId,
    selectedCategoryId,
    open && !isEditing
  );

  const latestTagIds = latestCategoryAccount?.tagIds ?? [];
  const currentTagSourceKey = `${counterpartyId ?? ''}:${selectedCategoryId ?? ''}`;

  useEffect(() => {
    if (!open || isEditing) return;

    setValue('categoryId', '');
    setCategoryManuallyChanged(false);
    setCategoryAutoApplied(false);
    setCopiedTagSourceKey(null);
    setCopiedAmountSourceKey(null);
  }, [counterpartyId, open, isEditing, setValue]);

  useEffect(() => {
    if (
      !open ||
      isEditing ||
      !counterpartyId ||
      isFetchingLatestAccount ||
      latestAccount === undefined ||
      categoryManuallyChanged
    ) {
      return;
    }

    const categoryId = latestAccount?.categoryId ?? '';
    setValue('categoryId', categoryId);

    if (!categoryId) return;

    setCategoryAutoApplied(true);
    const timeoutId = window.setTimeout(
      () => setCategoryAutoApplied(false),
      1800
    );
    return () => window.clearTimeout(timeoutId);
  }, [
    open,
    isEditing,
    counterpartyId,
    isFetchingLatestAccount,
    latestAccount,
    categoryManuallyChanged,
    setValue,
  ]);

  const copyLatestTags = () => {
    if (!counterpartyId || !selectedCategoryId || latestTagIds.length === 0) {
      return;
    }

    setValue('tagIds', latestTagIds, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    setCopiedTagSourceKey(currentTagSourceKey);
  };

  const copyLatestAmount = () => {
    const latestAmount = latestCategoryAccount?.amount;
    if (!counterpartyId || !selectedCategoryId || latestAmount == null) return;

    setUserInputMode('total');
    setUserInputValue(latestAmount);
    setCopiedAmountSourceKey(currentTagSourceKey);
  };

  useEffect(() => {
    if (userInputValue === null) return;

    if (userInputMode === 'total') {
      setValue('amount', userInputValue);
    } else if (isInstallment && installmentCount && installmentCount > 1) {
      setValue('amount', userInputValue * installmentCount);
    }
  }, [
    userInputMode,
    userInputValue,
    isInstallment,
    installmentCount,
    setValue,
  ]);

  const installmentPreview = useMemo(() => {
    if (!amount || amount <= 0 || !firstDueDate) return [];

    if (!isInstallment || !installmentCount || installmentCount <= 1) {
      return [
        {
          number: 1,
          dueDate: firstDueDate,
          amount,
        },
      ];
    }

    try {
      const dueDates = generateInstallmentDueDates(
        firstDueDate,
        installmentCount
      );
      const amounts = calculateInstallmentAmounts(amount, installmentCount);

      return dueDates.map((dueDate, index) => ({
        number: index + 1,
        dueDate,
        amount: amounts[index],
      }));
    } catch {
      return [];
    }
  }, [isInstallment, installmentCount, amount, firstDueDate]);

  const currencyFieldHelperText = useMemo(() => {
    if (
      userInputMode === 'total' &&
      isInstallment &&
      userInputValue &&
      installmentCount &&
      installmentCount > 1
    ) {
      return `${installmentCount}x de ${formatCurrency(userInputValue / installmentCount)}`;
    }
    if (
      userInputMode === 'perInstallment' &&
      isInstallment &&
      userInputValue &&
      installmentCount &&
      installmentCount > 1
    ) {
      return `Total: ${formatCurrency(userInputValue * installmentCount)} (${installmentCount}x)`;
    }
    if (userInputMode === 'perInstallment') {
      return 'Digite o valor de cada parcela';
    }
    return undefined;
  }, [userInputMode, isInstallment, userInputValue, installmentCount]);

  useEffect(() => {
    if (!open) return;

    setCopiedTagSourceKey(null);
    if (account) {
      const hasMultipleInstallments = account.totalInstallments > 1;
      setIsInstallment(hasMultipleInstallments && !hasRecordedSettlements);

      reset({
        amount: account.amount,
        firstDueDate:
          account.nextUnpaidDueDate?.split('T')[0] || getTodayLocalInput(),
        counterpartyId: account.counterpartyId,
        categoryId: account.categoryId || '',
        tagIds: account.tagIds,
        notes: account.notes || '',
        installmentCount: account.totalInstallments,
      });
      setUserInputValue(account.amount);
      setUserInputMode('total');
    } else if (initialDuplicateData) {
      const duplicatedCount = Math.max(
        1,
        initialDuplicateData.installmentCount || 1
      );
      setIsInstallment(duplicatedCount > 1);
      reset({
        amount: initialDuplicateData.amount,
        firstDueDate: initialDuplicateData.firstDueDate || getTodayLocalInput(),
        counterpartyId: initialDuplicateData.counterpartyId,
        categoryId: initialDuplicateData.categoryId || '',
        tagIds: initialDuplicateData.tagIds,
        notes: initialDuplicateData.notes || '',
        installmentCount: duplicatedCount,
      });
      setUserInputValue(initialDuplicateData.amount);
      setUserInputMode('total');
    } else {
      reset(getDefaultAccountValues());
      setUserInputValue(null);
      setUserInputMode('total');
      setIsInstallment(false);
    }
  }, [open, account, initialDuplicateData, hasRecordedSettlements, reset]);

  const performClose = () => {
    setDiscardConfirmOpen(false);
    reset();
    setIsInstallment(false);
    setUserInputValue(null);
    setUserInputMode('total');
    onClose();
  };

  const handleClose = () => {
    if (isSubmitting) return;
    if (isDirty) {
      setDiscardConfirmOpen(true);
      return;
    }
    performClose();
  };

  const handleFormSubmit = (data: AccountFormPayload) => {
    if (isEditing) {
      onSubmit(data, true);
      return;
    }

    const dueDates = isInstallment
      ? installmentPreview.map(p => p.dueDate)
      : [data.firstDueDate];

    onSubmit(
      {
        ...data,
        installmentCount: data.installmentCount || 1,
        dueDates,
      },
      false
    );
  };

  let currencyFieldLabel: string;
  if (userInputMode === 'total') {
    currencyFieldLabel = isInstallment ? 'Valor Total' : 'Valor';
  } else {
    currencyFieldLabel = 'Valor por Parcela';
  }

  const getCopyAmountTooltip = () => {
    if (!counterpartyId) {
      return `Selecione um ${copy.counterpartyLower} para buscar o valor`;
    }
    if (!selectedCategoryId) {
      return 'Selecione uma categoria para buscar o valor';
    }
    if (isFetchingLatestTags) return 'Buscando valor da última conta...';
    if (hasLatestTagsError) {
      return 'Não foi possível carregar o valor da última conta';
    }
    if (latestCategoryAccount === null) {
      return 'Nenhuma conta anterior encontrada para esta categoria';
    }
    if (copiedAmountSourceKey === currentTagSourceKey) {
      return 'Valor da última conta copiado';
    }
    return 'Copiar valor da última conta';
  };

  const getCopyTagsTooltip = () => {
    if (!counterpartyId) {
      return `Selecione um ${copy.counterpartyLower} para buscar tags`;
    }
    if (!selectedCategoryId) {
      return 'Selecione uma categoria para buscar tags';
    }
    if (isFetchingLatestTags) return 'Buscando tags da última conta...';
    if (hasLatestTagsError) {
      return 'Não foi possível carregar as tags da última conta';
    }
    if (latestCategoryAccount === null) {
      return 'Nenhuma conta anterior encontrada para esta categoria';
    }
    if (latestTagIds.length === 0) {
      return 'A última conta desta categoria não possui tags';
    }
    if (copiedTagSourceKey === currentTagSourceKey) {
      return 'Tags copiadas da última conta';
    }
    return 'Copiar tags da última conta';
  };

  return (
    <AnimatePresence>
      {open && (
        <Dialog
          key={copy.dialogKey}
          open={open}
          onClose={handleClose}
          maxWidth="md"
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
            } as Record<string, unknown>
          }
        >
          <form
            onSubmit={handleSubmit(handleFormSubmit)}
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
              <Typography variant="h6" component="span" fontWeight={600} noWrap>
                {isEditing ? copy.editTitle : copy.createTitle}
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
              {account && account.settledAmount > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  Esta conta possui {copy.settlementPlural} no valor de{' '}
                  {formatCurrency(account.settledAmount)}. Não é possível
                  alterar o valor total, parcelamento ou datas de vencimento.
                  Para visualizar o histórico completo, use o botão &quot;
                  {copy.settlementButton}&quot; na lista de contas.
                </Alert>
              )}

              <Grid container spacing={2} sx={{ mt: 0.5 }}>
                <Grid item xs={12} tablet={4} md={6}>
                  <Box
                    sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}
                  >
                    <Controller
                      name="counterpartyId"
                      control={control}
                      render={({ field }) => (
                        <Autocomplete
                          sx={{ flexGrow: 1 }}
                          options={counterparties}
                          filterOptions={filterCounterpartiesFromStart}
                          getOptionKey={item => item.id}
                          getOptionLabel={item => item.name}
                          isOptionEqualToValue={(option, value) =>
                            option.id === value.id
                          }
                          value={
                            counterparties.find(
                              item => item.id === field.value
                            ) ?? null
                          }
                          onChange={(_, item) => field.onChange(item?.id ?? '')}
                          onInputChange={(_, value) =>
                            setCounterpartySearchValue(value)
                          }
                          onBlur={field.onBlur}
                          noOptionsText={
                            counterpartySearchValue.trim()
                              ? `Nenhum ${copy.counterpartyLower} encontrado para "${counterpartySearchValue.trim()}"`
                              : `Nenhum ${copy.counterpartyLower} cadastrado`
                          }
                          renderInput={params => (
                            <TextField
                              {...params}
                              inputRef={field.ref}
                              label={copy.counterpartyLabel}
                              placeholder={`Selecione ou busque um ${copy.counterpartyLower}...`}
                              error={!!errors.counterpartyId}
                              helperText={errors.counterpartyId?.message}
                            />
                          )}
                        />
                      )}
                    />
                    {canCreateCounterparty && (
                      <Tooltip
                        title={`Cadastrar novo ${copy.counterpartyLower}`}
                        arrow
                      >
                        <IconButton
                          aria-label={`Cadastrar novo ${copy.counterpartyLower}`}
                          onClick={() => setQuickCounterpartyOpen(true)}
                          disabled={isSubmitting}
                          sx={{
                            width: 40,
                            height: 40,
                            flexShrink: 0,
                            color: 'primary.main',
                            backgroundColor: 'primary.lighter',
                            '&:hover': {
                              backgroundColor: 'primary.light',
                            },
                          }}
                        >
                          <AddIcon />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                </Grid>

                <Grid item xs={12} tablet={4} md={6}>
                  <Box sx={{ position: 'relative' }}>
                    <Controller
                      name="categoryId"
                      control={control}
                      render={({ field }) => (
                        <FormControl fullWidth size="small">
                          <InputLabel>Categoria</InputLabel>
                          <Select
                            {...field}
                            label="Categoria"
                            IconComponent={
                              isFetchingLatestAccount
                                ? CategoryLoadingIcon
                                : undefined
                            }
                            onChange={event => {
                              setCategoryManuallyChanged(true);
                              setCategoryAutoApplied(false);
                              setCopiedTagSourceKey(null);
                              setCopiedAmountSourceKey(null);
                              field.onChange(event);
                            }}
                            sx={{
                              transition: theme.transitions.create(
                                ['background-color'],
                                { duration: 250 }
                              ),
                              backgroundColor: categoryAutoApplied
                                ? 'action.selected'
                                : 'transparent',
                              '& .MuiOutlinedInput-notchedOutline': {
                                transition: theme.transitions.create(
                                  ['border-color'],
                                  { duration: 250 }
                                ),
                                borderColor: categoryAutoApplied
                                  ? 'success.main'
                                  : undefined,
                              },
                            }}
                          >
                            <MenuItem value="">Sem categoria</MenuItem>
                            {categories.map(category => (
                              <MenuItem key={category.id} value={category.id}>
                                <Box
                                  sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                  }}
                                >
                                  <Box
                                    sx={{
                                      width: 16,
                                      height: 16,
                                      borderRadius: '50%',
                                      backgroundColor:
                                        category.color || '#e0e0e0',
                                    }}
                                  />
                                  {category.name}
                                </Box>
                              </MenuItem>
                            ))}
                            <MenuItem
                              onClick={() => setQuickCategoryOpen(true)}
                              sx={{
                                borderTop: 1,
                                borderColor: 'divider',
                                color: 'primary.main',
                                fontWeight: 600,
                                '&:hover': {
                                  backgroundColor: 'primary.lighter',
                                },
                              }}
                            >
                              <AddIcon sx={{ mr: 1, fontSize: 20 }} />
                              Criar nova categoria
                            </MenuItem>
                          </Select>
                        </FormControl>
                      )}
                    />
                  </Box>
                </Grid>

                <Grid item xs={12} tablet={4} md={6}>
                  <CurrencyField
                    label={currencyFieldLabel}
                    fullWidth
                    value={userInputValue}
                    onChange={value => {
                      setUserInputValue(value);
                      setCopiedAmountSourceKey(null);
                    }}
                    disabled={isEditing && hasRecordedSettlements}
                    error={!!errors.amount}
                    helperText={
                      errors.amount?.message || currencyFieldHelperText
                    }
                    InputProps={{
                      endAdornment: !fullScreen &&
                        (!isEditing ||
                          (isInstallment && !hasRecordedSettlements)) && (
                          <InputAdornment position="end">
                            <Stack
                              direction="row"
                              alignItems="center"
                              spacing={0.25}
                            >
                              {isInstallment && (
                                <Tooltip
                                  title={`Alternar para valor ${userInputMode === 'total' ? 'por parcela' : 'total'}`}
                                  arrow
                                >
                                  <IconButton
                                    size="small"
                                    onClick={() => {
                                      setUserInputMode(
                                        userInputMode === 'total'
                                          ? 'perInstallment'
                                          : 'total'
                                      );
                                    }}
                                    sx={{
                                      color: 'primary.main',
                                      '&:hover': {
                                        backgroundColor: 'primary.lighter',
                                      },
                                    }}
                                  >
                                    <SwapHoriz />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {!isEditing && (
                                <Tooltip title={getCopyAmountTooltip()} arrow>
                                  <span>
                                    <IconButton
                                      size="small"
                                      onClick={copyLatestAmount}
                                      disabled={
                                        !counterpartyId ||
                                        !selectedCategoryId ||
                                        isFetchingLatestTags ||
                                        hasLatestTagsError ||
                                        latestCategoryAccount?.amount == null
                                      }
                                      aria-label={`Copiar valor da última conta deste ${copy.counterpartyLower} e categoria`}
                                      sx={{
                                        color:
                                          copiedAmountSourceKey ===
                                          currentTagSourceKey
                                            ? 'success.main'
                                            : 'primary.main',
                                      }}
                                    >
                                      {isFetchingLatestTags ? (
                                        <CircularProgress size={18} />
                                      ) : copiedAmountSourceKey ===
                                        currentTagSourceKey ? (
                                        <CheckIcon />
                                      ) : (
                                        <ContentCopy />
                                      )}
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              )}
                            </Stack>
                          </InputAdornment>
                        ),
                    }}
                  />
                  {fullScreen &&
                    (!isEditing ||
                      (isInstallment && !hasRecordedSettlements)) && (
                      <Stack
                        direction="row"
                        spacing={1}
                        flexWrap="wrap"
                        useFlexGap
                        sx={{ mt: 1 }}
                      >
                        {isInstallment && (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<SwapHoriz />}
                            onClick={() => {
                              setUserInputMode(
                                userInputMode === 'total'
                                  ? 'perInstallment'
                                  : 'total'
                              );
                            }}
                            sx={{ minHeight: 44 }}
                          >
                            {userInputMode === 'total'
                              ? 'Informar por parcela'
                              : 'Informar valor total'}
                          </Button>
                        )}
                        {!isEditing && (
                          <Button
                            size="small"
                            variant="outlined"
                            color={
                              copiedAmountSourceKey === currentTagSourceKey
                                ? 'success'
                                : 'primary'
                            }
                            onClick={copyLatestAmount}
                            disabled={
                              !counterpartyId ||
                              !selectedCategoryId ||
                              isFetchingLatestTags ||
                              hasLatestTagsError ||
                              latestCategoryAccount?.amount == null
                            }
                            startIcon={
                              isFetchingLatestTags ? (
                                <CircularProgress size={16} />
                              ) : copiedAmountSourceKey ===
                                currentTagSourceKey ? (
                                <CheckIcon />
                              ) : (
                                <ContentCopy />
                              )
                            }
                            sx={{ minHeight: 44 }}
                          >
                            {copiedAmountSourceKey === currentTagSourceKey
                              ? 'Valor copiado'
                              : 'Copiar último valor'}
                          </Button>
                        )}
                      </Stack>
                    )}
                </Grid>

                <Grid item xs={12} tablet={4} md={6}>
                  <Controller
                    name="firstDueDate"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label={
                          isInstallment
                            ? 'Vencimento da 1ª Parcela'
                            : 'Data de Vencimento'
                        }
                        type="date"
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        error={!!errors.firstDueDate}
                        helperText={errors.firstDueDate?.message}
                        disabled={isEditing}
                      />
                    )}
                  />
                </Grid>

                <Grid item xs={12} md={6}>
                  <Box
                    sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}
                  >
                    <Controller
                      name="tagIds"
                      control={control}
                      render={({ field }) => (
                        <Autocomplete
                          multiple
                          options={tags}
                          getOptionLabel={option => option.name}
                          value={tags.filter(tag =>
                            field.value?.includes(tag.id)
                          )}
                          onChange={(_, newValue) => {
                            field.onChange(newValue.map(tag => tag.id));
                          }}
                          renderInput={params => (
                            <TextField {...params} label="Tags" />
                          )}
                          renderTags={(value, getTagProps) =>
                            value.map((option, index) => (
                              <Chip
                                {...getTagProps({ index })}
                                key={option.id}
                                label={option.name}
                                size="small"
                                sx={{
                                  backgroundColor: option.color || '#e0e0e0',
                                  color: '#fff',
                                }}
                              />
                            ))
                          }
                          sx={{ flexGrow: 1 }}
                        />
                      )}
                    />
                    {!fullScreen && (
                      <>
                        <Tooltip title="Criar nova tag" arrow>
                          <IconButton
                            onClick={() => setQuickTagOpen(true)}
                            sx={{
                              color: 'primary.main',
                              backgroundColor: 'primary.lighter',
                              '&:hover': {
                                backgroundColor: 'primary.light',
                              },
                            }}
                          >
                            <AddIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={getCopyTagsTooltip()} arrow>
                          <span style={{ display: 'inline-flex' }}>
                            <IconButton
                              onClick={copyLatestTags}
                              disabled={
                                !counterpartyId ||
                                !selectedCategoryId ||
                                isFetchingLatestTags ||
                                hasLatestTagsError ||
                                latestCategoryAccount === null ||
                                latestCategoryAccount === undefined ||
                                latestTagIds.length === 0
                              }
                              aria-label={`Copiar tags da última conta deste ${copy.counterpartyLower} e categoria`}
                              sx={{
                                color:
                                  copiedTagSourceKey === currentTagSourceKey
                                    ? 'success.main'
                                    : 'primary.main',
                              }}
                            >
                              {isFetchingLatestTags ? (
                                <CircularProgress size={20} />
                              ) : copiedTagSourceKey === currentTagSourceKey ? (
                                <CheckIcon />
                              ) : (
                                <ContentCopy />
                              )}
                            </IconButton>
                          </span>
                        </Tooltip>
                      </>
                    )}
                  </Box>
                  {fullScreen && (
                    <Stack
                      direction="row"
                      spacing={1}
                      flexWrap="wrap"
                      useFlexGap
                      sx={{ mt: 1 }}
                    >
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={() => setQuickTagOpen(true)}
                        sx={{ minHeight: 44 }}
                      >
                        Nova tag
                      </Button>
                      {!isEditing && (
                        <Button
                          size="small"
                          variant="outlined"
                          color={
                            copiedTagSourceKey === currentTagSourceKey
                              ? 'success'
                              : 'primary'
                          }
                          onClick={copyLatestTags}
                          disabled={
                            !counterpartyId ||
                            !selectedCategoryId ||
                            isFetchingLatestTags ||
                            hasLatestTagsError ||
                            latestCategoryAccount === null ||
                            latestCategoryAccount === undefined ||
                            latestTagIds.length === 0
                          }
                          startIcon={
                            isFetchingLatestTags ? (
                              <CircularProgress size={16} />
                            ) : copiedTagSourceKey === currentTagSourceKey ? (
                              <CheckIcon />
                            ) : (
                              <ContentCopy />
                            )
                          }
                          sx={{ minHeight: 44 }}
                        >
                          {copiedTagSourceKey === currentTagSourceKey
                            ? 'Tags copiadas'
                            : 'Copiar tags'}
                        </Button>
                      )}
                    </Stack>
                  )}
                </Grid>

                <Grid item xs={12}>
                  <Controller
                    name="notes"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Observações"
                        fullWidth
                        multiline
                        rows={3}
                      />
                    )}
                  />
                </Grid>

                <Grid item xs={12}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={isInstallment}
                        onChange={e => {
                          setIsInstallment(e.target.checked);
                          setValue(
                            'installmentCount',
                            e.target.checked ? 2 : 1
                          );
                        }}
                        disabled={isEditing}
                      />
                    }
                    label={copy.installmentToggleLabel}
                  />
                </Grid>

                {isInstallment && (
                  <>
                    <Grid item xs={12} sm={6}>
                      <Controller
                        name="installmentCount"
                        control={control}
                        render={({ field }) => (
                          <TextField
                            {...field}
                            label="Quantidade de Parcelas"
                            type="number"
                            fullWidth
                            InputProps={{
                              inputProps: { min: 2, max: 120 },
                            }}
                            error={!!errors.installmentCount}
                            helperText={errors.installmentCount?.message}
                            disabled={isEditing}
                          />
                        )}
                      />
                    </Grid>

                    {installmentPreview.length > 0 && (
                      <Grid item xs={12}>
                        <Paper
                          elevation={0}
                          sx={{
                            mt: 1,
                            p: 2.5,
                            background: currentTheme =>
                              `linear-gradient(135deg, ${currentTheme.palette.primary.main}08 0%, ${currentTheme.palette.primary.main}03 100%)`,
                            border: 1,
                            borderColor: 'primary.light',
                            borderRadius: 2,
                          }}
                        >
                          <Stack spacing={2}>
                            <Box>
                              <Typography
                                variant="subtitle1"
                                fontWeight={600}
                                color="primary"
                                gutterBottom
                              >
                                Prévia do Parcelamento
                              </Typography>
                              <Stack
                                direction="row"
                                spacing={3}
                                flexWrap="wrap"
                                sx={{ mt: 1.5 }}
                              >
                                <Stack
                                  direction="row"
                                  spacing={0.5}
                                  alignItems="center"
                                >
                                  <Numbers fontSize="small" color="action" />
                                  <Typography
                                    variant="body2"
                                    color="text.secondary"
                                  >
                                    {installmentCount}x parcelas
                                  </Typography>
                                </Stack>
                                <Stack
                                  direction="row"
                                  spacing={0.5}
                                  alignItems="center"
                                >
                                  <AttachMoney
                                    fontSize="small"
                                    color="action"
                                  />
                                  <Typography
                                    variant="body2"
                                    color="text.secondary"
                                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                                  >
                                    Média:{' '}
                                    {formatCurrency(
                                      (() => {
                                        const amounts =
                                          calculateInstallmentAmounts(
                                            amount,
                                            installmentCount || 1
                                          );
                                        return (
                                          amounts.reduce(
                                            (sum, val) => sum + val,
                                            0
                                          ) / amounts.length
                                        );
                                      })()
                                    )}
                                  </Typography>
                                </Stack>
                                <Stack
                                  direction="row"
                                  spacing={0.5}
                                  alignItems="center"
                                >
                                  <CalendarToday
                                    fontSize="small"
                                    color="action"
                                  />
                                  <Typography
                                    variant="body2"
                                    color="text.secondary"
                                  >
                                    {format(
                                      new Date(
                                        installmentPreview[0].dueDate +
                                          'T12:00:00'
                                      ),
                                      'dd/MM/yyyy'
                                    )}
                                    {' → '}
                                    {format(
                                      new Date(
                                        installmentPreview[
                                          installmentPreview.length - 1
                                        ].dueDate + 'T12:00:00'
                                      ),
                                      'dd/MM/yyyy'
                                    )}
                                  </Typography>
                                </Stack>
                              </Stack>
                            </Box>

                            <Divider />

                            <Box
                              sx={{
                                maxHeight: {
                                  xs: 'none',
                                  md:
                                    (installmentCount || 1) <= 6 ? 'auto' : 340,
                                },
                                overflow: { xs: 'visible', md: 'auto' },
                                pr: { xs: 0, md: 0.5 },
                                '&::-webkit-scrollbar': {
                                  width: '8px',
                                },
                                '&::-webkit-scrollbar-track': {
                                  background: 'rgba(0,0,0,0.05)',
                                  borderRadius: '4px',
                                },
                                '&::-webkit-scrollbar-thumb': {
                                  background: 'rgba(0,0,0,0.2)',
                                  borderRadius: '4px',
                                  '&:hover': {
                                    background: 'rgba(0,0,0,0.3)',
                                  },
                                },
                              }}
                            >
                              <Grid container spacing={1.5}>
                                {installmentPreview.map((preview, index) => {
                                  const gridSize =
                                    getGridSize(installmentCount);
                                  return (
                                    <Grid
                                      item
                                      xs={gridSize.xs}
                                      sm={gridSize.sm}
                                      md={gridSize.md}
                                      key={preview.number}
                                    >
                                      <Paper
                                        elevation={0}
                                        sx={{
                                          p: 1.5,
                                          border: 1,
                                          borderColor: getBorderColor(
                                            index,
                                            installmentPreview.length
                                          ),
                                          borderRadius: 1.5,
                                          backgroundColor: 'background.paper',
                                          transition: 'all 0.2s ease-in-out',
                                          '&:hover': {
                                            boxShadow: 2,
                                            transform: 'translateY(-2px)',
                                            borderColor: getHoverBorderColor(
                                              index,
                                              installmentPreview.length
                                            ),
                                          },
                                        }}
                                      >
                                        <Stack spacing={0.5}>
                                          <Stack
                                            direction="row"
                                            justifyContent="space-between"
                                            alignItems="center"
                                          >
                                            <Chip
                                              label={`${preview.number}/${installmentCount}`}
                                              size="small"
                                              color={getChipColor(
                                                index,
                                                installmentPreview.length
                                              )}
                                              sx={{
                                                fontWeight: 600,
                                                fontSize: '0.75rem',
                                              }}
                                            />
                                            <Typography
                                              variant="subtitle2"
                                              fontWeight={700}
                                              color="primary.main"
                                              sx={{
                                                fontVariantNumeric:
                                                  'tabular-nums',
                                              }}
                                            >
                                              {formatCurrency(preview.amount)}
                                            </Typography>
                                          </Stack>
                                          <Stack
                                            direction="row"
                                            spacing={0.5}
                                            alignItems="center"
                                          >
                                            <CalendarToday
                                              sx={{
                                                fontSize: 14,
                                                color: 'text.secondary',
                                              }}
                                            />
                                            <Typography
                                              variant="body2"
                                              color="text.secondary"
                                            >
                                              {format(
                                                new Date(
                                                  preview.dueDate + 'T12:00:00'
                                                ),
                                                "dd 'de' MMMM 'de' yyyy",
                                                { locale: ptBR }
                                              )}
                                            </Typography>
                                          </Stack>
                                        </Stack>
                                      </Paper>
                                    </Grid>
                                  );
                                })}
                              </Grid>
                            </Box>
                          </Stack>
                        </Paper>
                      </Grid>
                    )}
                  </>
                )}

                {!isEditing && installmentPreview.length > 0 && (
                  <Grid item xs={12}>
                    <InlinePaymentForm
                      control={control}
                      watch={watch}
                      errors={errors}
                      installmentPreview={installmentPreview}
                      accountType={mode}
                      onValidationChange={setPaymentFormValid}
                    />
                  </Grid>
                )}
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
                disabled={isSubmitting || !paymentFormValid}
                startIcon={isSubmitting ? <CircularProgress size={16} /> : null}
              >
                {isEditing ? 'Salvar' : 'Criar'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}

      <QuickCreateCategory
        key="quick-create-category"
        open={quickCategoryOpen}
        type={copy.categoryType}
        onClose={() => setQuickCategoryOpen(false)}
        onCreated={category => {
          setValue('categoryId', category.id);
        }}
      />

      <QuickCreateTag
        key="quick-create-tag"
        open={quickTagOpen}
        onClose={() => setQuickTagOpen(false)}
        onCreated={tag => {
          const currentTags = watch('tagIds') || [];
          setValue('tagIds', [...currentTags, tag.id]);
        }}
      />

      <QuickCreateCounterparty
        key="quick-create-counterparty"
        open={quickCounterpartyOpen}
        mode={mode}
        onClose={() => setQuickCounterpartyOpen(false)}
        onCreated={created => {
          setValue('counterpartyId', created.id, { shouldDirty: true });
        }}
      />

      <ConfirmDialog
        open={discardConfirmOpen}
        title="Descartar alterações?"
        message="Você possui alterações não salvas neste formulário. Se fechar agora, os dados digitados serão perdidos."
        confirmLabel="Descartar"
        confirmColor="warning"
        cancelText="Continuar editando"
        onConfirm={performClose}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </AnimatePresence>
  );
};
