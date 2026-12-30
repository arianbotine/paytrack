import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
  Typography,
  Paper,
  Stack,
  Divider,
  IconButton,
  Tooltip,
  CircularProgress,
  Collapse,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import { createFilterOptions } from '@mui/material/Autocomplete';
import { alpha } from '@mui/material/styles';
import CalendarToday from '@mui/icons-material/CalendarToday';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import SwapHoriz from '@mui/icons-material/SwapHoriz';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import BusinessIcon from '@mui/icons-material/Business';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import NotesIcon from '@mui/icons-material/Notes';
import { useForm, Controller, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAuthStore } from '../../lib/stores/authStore';
import { PAYMENT_METHODS } from '../../features/payments/types';
import { formatCurrency } from '../utils/currencyUtils';
import { getTodayLocalInput } from '../utils/dateUtils';
import { getAccessibleTextColor } from '../utils/entityColors';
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
import { RecurrenceConfigSection } from './RecurrenceConfigSection';
import {
  generateRecurrencePreviewDates,
  RECURRENCE_FREQUENCY_LABELS,
  type RecurrenceInput,
} from '../utils/recurrenceUtils';
import {
  CalendarReminderSection,
  type CalendarReminderFormState,
  type CalendarReminderSubmissionError,
} from '../../features/integrations/components/CalendarReminderSection';
import { useGoogleCalendarIntegration } from '../../features/integrations/hooks/useGoogleCalendarIntegration';
import type { CalendarReminderInput } from '../../features/integrations/services/integrationsService';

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
  calendarReminder?: CalendarReminderInput;
  recurrence?: RecurrenceInput;
}

export interface AccountFormSubmitOptions {
  keepOpen?: boolean;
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
  firstDueDate?: string;
  counterpartyId: string;
  categoryId?: string | null;
  tagIds: string[];
  notes?: string | null;
  installmentCount: number;
  preferRecurring?: boolean;
  lockCounterparty?: boolean;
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
  resetSignal?: number;
  calendarReminderError?: CalendarReminderSubmissionError | null;
  onClearCalendarReminderError?: () => void;
  useLatestAccount: (
    counterpartyId: string | undefined,
    enabled: boolean
  ) => LatestAccountQueryResult;
  useLatestByCategory: (
    counterpartyId: string | undefined,
    categoryId: string | undefined,
    enabled: boolean
  ) => LatestCategoryAccountQueryResult;
  onSubmit: (
    data: AccountFormPayload,
    isEditing: boolean,
    options?: AccountFormSubmitOptions
  ) => void;
  onClose: () => void;
}

interface InstallmentPreviewItem {
  number: number;
  dueDate: string;
  amount: number;
}

const QUICK_INSTALLMENT_OPTIONS = [1, 2, 3, 6, 12] as const;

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
    actionLabel: 'pagamento' as const,
    settledStatusLabel: 'pago',
    settledPluralStatusLabel: 'pagas',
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
    actionLabel: 'recebimento' as const,
    settledStatusLabel: 'recebido',
    settledPluralStatusLabel: 'recebidas',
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
    payment: {
      installmentNumbers: [],
      paymentDate: getTodayLocalInput(),
      paymentMethod: undefined,
      reference: '',
      notes: '',
    },
  };
}

function serializePaymentDate(dateStr?: string): string | undefined {
  if (!dateStr) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    if (dateStr === getTodayLocalInput()) {
      return new Date().toISOString();
    }
    return new Date(`${dateStr}T12:00:00`).toISOString();
  }
  return dateStr;
}

function getPaymentMethodLabel(method?: string): string {
  if (!method) return '';
  return PAYMENT_METHODS.find(item => item.value === method)?.label ?? method;
}

interface InstallmentPreviewCompactProps {
  installmentCount: number;
  amount: number;
  installmentPreview: InstallmentPreviewItem[];
  expanded: boolean;
  onToggleExpanded: () => void;
}

const InstallmentPreviewCompact: React.FC<InstallmentPreviewCompactProps> = ({
  installmentCount,
  amount,
  installmentPreview,
  expanded,
  onToggleExpanded,
}) => {
  const averageAmount = useMemo(() => {
    const amounts = calculateInstallmentAmounts(amount, installmentCount || 1);
    return amounts.reduce((sum, val) => sum + val, 0) / amounts.length;
  }, [amount, installmentCount]);

  if (installmentPreview.length <= 1) return null;

  const firstDateFormatted = format(
    new Date(`${installmentPreview[0].dueDate}T12:00:00`),
    'dd/MM/yyyy'
  );
  const lastDateFormatted = format(
    new Date(
      `${installmentPreview[installmentPreview.length - 1].dueDate}T12:00:00`
    ),
    'dd/MM/yyyy'
  );

  return (
    <Paper
      elevation={0}
      sx={{
        p: 1.5,
        border: 1,
        borderColor: 'divider',
        borderRadius: 2,
        bgcolor: 'action.hover',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={1}
      >
        <Typography
          variant="body2"
          fontWeight={500}
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {installmentCount}x de ~{formatCurrency(averageAmount)} ·{' '}
          {firstDateFormatted} → {lastDateFormatted}
        </Typography>
        <Button
          size="small"
          variant="text"
          onClick={onToggleExpanded}
          endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          aria-expanded={expanded}
          sx={{ minHeight: 36, flexShrink: 0 }}
        >
          {expanded
            ? 'Ocultar cronograma'
            : `Ver cronograma das ${installmentCount} parcelas`}
        </Button>
      </Stack>

      <Collapse in={expanded}>
        <Divider sx={{ my: 1.5 }} />
        <Box
          sx={{
            maxHeight: {
              xs: 'none',
              md: installmentCount <= 6 ? 'auto' : 280,
            },
            overflow: { xs: 'visible', md: 'auto' },
            pr: { xs: 0, md: 0.5 },
          }}
        >
          <Grid container spacing={1}>
            {installmentPreview.map((preview, index) => {
              const gridSize = getGridSize(installmentCount);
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
                      p: 1.25,
                      border: 1,
                      borderColor: getBorderColor(
                        index,
                        installmentPreview.length
                      ),
                      borderRadius: 1.5,
                      backgroundColor: 'background.paper',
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
                          color={getChipColor(index, installmentPreview.length)}
                          sx={{
                            fontWeight: 600,
                            fontSize: '0.75rem',
                          }}
                        />
                        <Typography
                          variant="subtitle2"
                          fontWeight={700}
                          color="primary.main"
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatCurrency(preview.amount)}
                        </Typography>
                      </Stack>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <CalendarToday
                          sx={{ fontSize: 13, color: 'text.secondary' }}
                        />
                        <Typography variant="caption" color="text.secondary">
                          {format(
                            new Date(`${preview.dueDate}T12:00:00`),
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
      </Collapse>
    </Paper>
  );
};

interface AccountFormSummaryBarProps {
  amount: number;
  isInstallment: boolean;
  installmentCount: number;
  isRecurring: boolean;
  recurrenceConfig: RecurrenceInput;
  firstDueDate: string;
  paymentEnabled: boolean;
  selectedInstallmentNumbers: number[];
  paymentMethod?: string;
  mode: 'payable' | 'receivable';
}

const AccountFormSummaryBar: React.FC<AccountFormSummaryBarProps> = ({
  amount,
  isInstallment,
  installmentCount,
  isRecurring,
  recurrenceConfig,
  firstDueDate,
  paymentEnabled,
  selectedInstallmentNumbers,
  paymentMethod,
  mode,
}) => {
  if (!amount || amount <= 0) return null;

  const copy = MODE_COPY[mode];
  const recurringDatesCount = isRecurring
    ? generateRecurrencePreviewDates(firstDueDate, recurrenceConfig).length
    : 0;
  const conditionText = isRecurring
    ? `Recorrente ${RECURRENCE_FREQUENCY_LABELS[recurrenceConfig.frequency]} (${recurringDatesCount}x de ${formatCurrency(amount)})`
    : isInstallment && installmentCount > 1
      ? `${installmentCount}x de ~${formatCurrency(amount / installmentCount)}`
      : 'À vista';

  const dueText = firstDueDate
    ? format(new Date(`${firstDueDate}T12:00:00`), 'dd/MM/yyyy')
    : '';

  let statusText = 'Pendente';
  if (!isRecurring && paymentEnabled && selectedInstallmentNumbers.length > 0) {
    const methodLabel = getPaymentMethodLabel(paymentMethod);
    const viaSuffix = methodLabel ? ` via ${methodLabel}` : '';
    if (!isInstallment || installmentCount <= 1) {
      statusText = `${copy.settledStatusLabel.charAt(0).toUpperCase()}${copy.settledStatusLabel.slice(1)}${viaSuffix}`;
    } else if (selectedInstallmentNumbers.length === installmentCount) {
      statusText = `Todas ${copy.settledPluralStatusLabel}${viaSuffix}`;
    } else {
      statusText = `${selectedInstallmentNumbers.length}/${installmentCount} ${copy.settledPluralStatusLabel}${viaSuffix}`;
    }
  }

  return (
    <Box
      sx={{
        px: { xs: 2, sm: 3 },
        py: 1,
        borderTop: 1,
        borderColor: 'divider',
        bgcolor: 'action.hover',
      }}
    >
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        <Box component="strong" sx={{ color: 'text.primary' }}>
          {formatCurrency(amount)}
        </Box>
        {` · ${conditionText}`}
        {dueText ? ` · 1º venc. ${dueText}` : ''}
        {` · ${statusText}`}
      </Typography>
    </Box>
  );
};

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
  resetSignal = 0,
  calendarReminderError = null,
  onClearCalendarReminderError,
  useLatestAccount,
  useLatestByCategory,
  onSubmit,
  onClose,
}) => {
  const copy = MODE_COPY[mode];
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));
  const activeOrganizationName = useAuthStore(
    state => state.user?.currentOrganization?.name
  );

  const isEditing = !!account;
  const hasRecordedSettlements =
    !!account && (account.settledAmount > 0 || account.status !== 'PENDING');

  const counterpartyInputRef = useRef<HTMLInputElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const firstDueDateInputRef = useRef<HTMLInputElement | null>(null);
  const keepOpenSubmitRef = useRef(false);
  const previousResetSignalRef = useRef(resetSignal);
  const protectedDuplicateCounterpartyRef = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const [isInstallment, setIsInstallment] = useState(false);
  const [showCustomInstallments, setShowCustomInstallments] = useState(false);
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [paymentEnabled, setPaymentEnabled] = useState(false);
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
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [dueDateAdjusted, setDueDateAdjusted] = useState(false);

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

  const installmentCount = watch('installmentCount') || 1;
  const amount = watch('amount');
  const firstDueDate = watch('firstDueDate');
  const counterpartyId = watch('counterpartyId');
  const selectedCategoryId = watch('categoryId');
  const selectedPaymentInstallments = watch('payment.installmentNumbers') || [];
  const selectedPaymentMethod = watch('payment.paymentMethod');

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

  const latestTagIds = useMemo(
    () => latestCategoryAccount?.tagIds ?? [],
    [latestCategoryAccount?.tagIds]
  );
  const latestTagNames = useMemo(
    () =>
      latestTagIds
        .map(id => tags.find(tag => tag.id === id)?.name)
        .filter((name): name is string => Boolean(name)),
    [latestTagIds, tags]
  );
  const currentTagSourceKey = `${counterpartyId ?? ''}:${selectedCategoryId ?? ''}`;

  const { data: googleCalendarStatus } = useGoogleCalendarIntegration(
    open && !isEditing
  );

  const defaultCalendarReminderState = useMemo<CalendarReminderFormState>(
    () => ({
      enabled: Boolean(
        googleCalendarStatus?.status === 'ACTIVE' &&
        googleCalendarStatus.autoEnableOnCreate
      ),
      reminderHour: googleCalendarStatus?.defaultReminderHour || '09:00',
      offsetsMinutes: googleCalendarStatus?.defaultOffsetsMinutes?.length
        ? googleCalendarStatus.defaultOffsetsMinutes
        : [1440],
      method: googleCalendarStatus?.defaultMethod || 'POPUP',
    }),
    [googleCalendarStatus]
  );

  const [calendarReminderState, setCalendarReminderState] =
    useState<CalendarReminderFormState>(defaultCalendarReminderState);
  const [calendarReminderDirty, setCalendarReminderDirty] = useState(false);

  const defaultRecurrenceConfig = useMemo<RecurrenceInput>(
    () => ({
      frequency: 'MONTHLY',
      endType: 'END_OF_YEAR',
      endMonth: 12,
      endYear: new Date().getFullYear(),
      maxOccurrences: 12,
    }),
    []
  );
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceConfig, setRecurrenceConfig] = useState<RecurrenceInput>(
    defaultRecurrenceConfig
  );
  const [recurrenceDirty, setRecurrenceDirty] = useState(false);
  const [recurrenceError, setRecurrenceError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || isEditing || calendarReminderDirty) return;
    setCalendarReminderState(defaultCalendarReminderState);
  }, [open, isEditing, calendarReminderDirty, defaultCalendarReminderState]);

  const handleCalendarReminderChange = (next: CalendarReminderFormState) => {
    setCalendarReminderState(next);
    setCalendarReminderDirty(true);
    onClearCalendarReminderError?.();
  };

  const totalInstallmentsForReminder = isInstallment
    ? Math.max(1, installmentCount || 1)
    : 1;
  const settledOnCreateCount = paymentEnabled
    ? selectedPaymentInstallments.length
    : 0;
  const allInstallmentsSettledOnCreate =
    paymentEnabled && settledOnCreateCount >= totalInstallmentsForReminder;
  const pendingInstallmentsForReminder = Math.max(
    0,
    totalInstallmentsForReminder - settledOnCreateCount
  );

  const resetForNextCreation = useCallback(() => {
    reset(getDefaultAccountValues());
    setIsInstallment(false);
    setShowCustomInstallments(false);
    setScheduleExpanded(false);
    setNotesExpanded(false);
    setPaymentEnabled(false);
    setIsRecurring(false);
    setRecurrenceConfig(defaultRecurrenceConfig);
    setRecurrenceDirty(false);
    setRecurrenceError(null);
    setCalendarReminderState(defaultCalendarReminderState);
    setCalendarReminderDirty(false);
    setUserInputValue(null);
    setUserInputMode('total');
    setCopiedTagSourceKey(null);
    setCopiedAmountSourceKey(null);
    setCategoryManuallyChanged(false);
    setCategoryAutoApplied(false);
    setIsDuplicating(false);
    setDueDateAdjusted(false);
    protectedDuplicateCounterpartyRef.current = null;
    window.setTimeout(() => {
      counterpartyInputRef.current?.focus();
    }, 50);
  }, [reset, defaultCalendarReminderState]);

  useEffect(() => {
    if (!open) {
      setCounterpartySearchValue('');
      return;
    }

    if (!isEditing) {
      const targetInput = initialDuplicateData
        ? firstDueDateInputRef
        : counterpartyInputRef;
      const timeoutId = window.setTimeout(() => {
        targetInput.current?.focus();
      }, 60);
      return () => window.clearTimeout(timeoutId);
    }
  }, [open, isEditing, initialDuplicateData]);

  useEffect(() => {
    if (resetSignal !== previousResetSignalRef.current) {
      previousResetSignalRef.current = resetSignal;
      if (open && !isEditing) {
        resetForNextCreation();
      }
    }
  }, [resetSignal, open, isEditing, resetForNextCreation]);

  useEffect(() => {
    if (!open || isEditing) return;

    if (
      protectedDuplicateCounterpartyRef.current &&
      counterpartyId === protectedDuplicateCounterpartyRef.current
    ) {
      return;
    }

    protectedDuplicateCounterpartyRef.current = null;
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
    setCategoryAutoApplied(Boolean(categoryId));
  }, [
    open,
    isEditing,
    counterpartyId,
    isFetchingLatestAccount,
    latestAccount,
    categoryManuallyChanged,
    setValue,
  ]);

  const applyAmountChange = useCallback(
    (
      nextInputValue: number | null,
      nextMode: 'total' | 'perInstallment' = userInputMode,
      nextIsInstallment: boolean = isInstallment,
      nextInstallmentCount: number = installmentCount
    ) => {
      setUserInputValue(nextInputValue);
      if (nextInputValue === null) {
        setValue('amount', 0, { shouldDirty: true, shouldValidate: true });
        return;
      }

      const computedAmount =
        nextMode === 'perInstallment' &&
        nextIsInstallment &&
        nextInstallmentCount > 1
          ? Math.round(nextInputValue * nextInstallmentCount * 100) / 100
          : nextInputValue;

      setValue('amount', computedAmount, {
        shouldDirty: true,
        shouldValidate: true,
      });
    },
    [isInstallment, installmentCount, setValue, userInputMode]
  );

  const handleInstallmentSelection = (count: number) => {
    const nextIsInstallment = count > 1;
    setIsInstallment(nextIsInstallment);
    setShowCustomInstallments(
      nextIsInstallment &&
        !QUICK_INSTALLMENT_OPTIONS.includes(
          count as (typeof QUICK_INSTALLMENT_OPTIONS)[number]
        )
    );
    setValue('installmentCount', count, {
      shouldDirty: true,
      shouldValidate: true,
    });

    if (!nextIsInstallment) {
      setScheduleExpanded(false);
      if (userInputMode === 'perInstallment') {
        setUserInputMode('total');
        if (userInputValue !== null) {
          setValue('amount', userInputValue, {
            shouldDirty: true,
            shouldValidate: true,
          });
        }
      }
      return;
    }

    if (userInputValue !== null && userInputMode === 'perInstallment') {
      setValue('amount', Math.round(userInputValue * count * 100) / 100, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  const handleCustomInstallmentChange = (rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) {
      setValue('installmentCount', undefined, { shouldDirty: true });
      return;
    }
    const clamped = Math.min(120, Math.max(2, parsed));
    setValue('installmentCount', clamped, {
      shouldDirty: true,
      shouldValidate: true,
    });
    if (userInputValue !== null && userInputMode === 'perInstallment') {
      setValue('amount', Math.round(userInputValue * clamped * 100) / 100, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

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
    applyAmountChange(latestAmount, 'total', isInstallment, installmentCount);
    setCopiedAmountSourceKey(currentTagSourceKey);
  };

  const installmentPreview = useMemo<InstallmentPreviewItem[]>(() => {
    if (!amount || amount <= 0 || !firstDueDate) return [];

    if (!isInstallment || installmentCount <= 1) {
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
      installmentCount > 1
    ) {
      return `${installmentCount}x de ${formatCurrency(userInputValue / installmentCount)}`;
    }
    if (
      userInputMode === 'perInstallment' &&
      isInstallment &&
      userInputValue &&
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
    setCopiedAmountSourceKey(null);
    setScheduleExpanded(false);
    setPaymentEnabled(false);
    setIsRecurring(false);
    setRecurrenceConfig(defaultRecurrenceConfig);
    setRecurrenceDirty(false);
    setRecurrenceError(null);
    setCalendarReminderDirty(false);
    setCalendarReminderState(defaultCalendarReminderState);

    if (account) {
      const hasMultipleInstallments = account.totalInstallments > 1;
      setIsInstallment(hasMultipleInstallments && !hasRecordedSettlements);
      setShowCustomInstallments(
        hasMultipleInstallments &&
          !QUICK_INSTALLMENT_OPTIONS.includes(
            account.totalInstallments as (typeof QUICK_INSTALLMENT_OPTIONS)[number]
          )
      );
      setNotesExpanded(Boolean(account.notes?.trim()));
      setCategoryManuallyChanged(Boolean(account.categoryId));
      setCategoryAutoApplied(false);
      setIsDuplicating(false);
      setDueDateAdjusted(false);
      protectedDuplicateCounterpartyRef.current = null;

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
      setShowCustomInstallments(
        duplicatedCount > 1 &&
          !QUICK_INSTALLMENT_OPTIONS.includes(
            duplicatedCount as (typeof QUICK_INSTALLMENT_OPTIONS)[number]
          )
      );
      setNotesExpanded(Boolean(initialDuplicateData.notes?.trim()));
      setCategoryManuallyChanged(Boolean(initialDuplicateData.categoryId));
      setCategoryAutoApplied(false);
      setIsDuplicating(true);
      setIsRecurring(Boolean(initialDuplicateData.preferRecurring));
      setDueDateAdjusted(false);
      protectedDuplicateCounterpartyRef.current =
        initialDuplicateData.counterpartyId;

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
      setIsInstallment(false);
      setShowCustomInstallments(false);
      setNotesExpanded(false);
      setCategoryManuallyChanged(false);
      setCategoryAutoApplied(false);
      setIsDuplicating(false);
      setDueDateAdjusted(false);
      protectedDuplicateCounterpartyRef.current = null;
      reset(getDefaultAccountValues());
      setUserInputValue(null);
      setUserInputMode('total');
    }
  }, [open, account, initialDuplicateData, hasRecordedSettlements, reset]);

  const performClose = () => {
    setDiscardConfirmOpen(false);
    reset(getDefaultAccountValues());
    setIsInstallment(false);
    setShowCustomInstallments(false);
    setScheduleExpanded(false);
    setNotesExpanded(false);
    setPaymentEnabled(false);
    setIsRecurring(false);
    setRecurrenceConfig(defaultRecurrenceConfig);
    setRecurrenceDirty(false);
    setRecurrenceError(null);
    setCalendarReminderDirty(false);
    setCalendarReminderState(defaultCalendarReminderState);
    onClearCalendarReminderError?.();
    setUserInputValue(null);
    setUserInputMode('total');
    setIsDuplicating(false);
    setDueDateAdjusted(false);
    protectedDuplicateCounterpartyRef.current = null;
    onClose();
  };

  const handleClose = () => {
    if (isSubmitting) return;
    if (isDirty || calendarReminderDirty || recurrenceDirty) {
      setDiscardConfirmOpen(true);
      return;
    }
    performClose();
  };

  const handleCreationModeChange = (
    _: React.MouseEvent<HTMLElement>,
    nextMode: 'standard' | 'recurring' | null
  ) => {
    if (!nextMode) return;
    const enteringRecurring = nextMode === 'recurring';
    setIsRecurring(enteringRecurring);
    setRecurrenceDirty(true);
    setRecurrenceError(null);

    if (enteringRecurring) {
      setIsInstallment(false);
      setShowCustomInstallments(false);
      setScheduleExpanded(false);
      setUserInputMode('total');
      setValue('installmentCount', 1, { shouldDirty: true });
      setPaymentEnabled(false);
      setValue('payment', undefined, { shouldDirty: true });
    }
  };

  const handleFormSubmit = (data: AccountFormPayload) => {
    const keepOpen = keepOpenSubmitRef.current;
    keepOpenSubmitRef.current = false;

    if (isEditing) {
      onSubmit(data, true, { keepOpen: false });
      return;
    }

    if (isRecurring) {
      if (recurrenceConfig.endType === 'UNTIL_MONTH') {
        const startMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(
          data.firstDueDate || ''
        );
        if (
          startMatch &&
          recurrenceConfig.endYear &&
          recurrenceConfig.endMonth
        ) {
          const startYm =
            Number(startMatch[1]) * 12 + (Number(startMatch[2]) - 1);
          const endYm =
            recurrenceConfig.endYear * 12 + (recurrenceConfig.endMonth - 1);
          if (endYm < startYm) {
            setRecurrenceError(
              'O mês final da recorrência não pode ser anterior ao primeiro vencimento.'
            );
            return;
          }
        }
      }
      setRecurrenceError(null);

      onSubmit(
        {
          ...data,
          installmentCount: 1,
          dueDates: [data.firstDueDate],
          payment: undefined,
          calendarReminder: undefined,
          recurrence: {
            frequency: recurrenceConfig.frequency,
            endType: recurrenceConfig.endType,
            ...(recurrenceConfig.endType === 'UNTIL_MONTH'
              ? {
                  endMonth: recurrenceConfig.endMonth,
                  endYear: recurrenceConfig.endYear,
                }
              : {}),
            ...(recurrenceConfig.endType === 'OCCURRENCE_COUNT'
              ? { maxOccurrences: recurrenceConfig.maxOccurrences }
              : {}),
          },
        },
        false,
        { keepOpen }
      );
      return;
    }

    const dueDates = isInstallment
      ? installmentPreview.map(p => p.dueDate)
      : [data.firstDueDate];

    const normalizedPayment =
      paymentEnabled && data.payment
        ? {
            ...data.payment,
            paymentDate: serializePaymentDate(data.payment.paymentDate),
          }
        : undefined;

    const normalizedCalendarReminder: CalendarReminderInput | undefined =
      googleCalendarStatus?.status === 'ACTIVE' &&
      calendarReminderState.enabled &&
      !allInstallmentsSettledOnCreate
        ? {
            enabled: true,
            reminderHour: calendarReminderState.reminderHour,
            offsetsMinutes: calendarReminderState.offsetsMinutes,
            method: calendarReminderState.method,
          }
        : undefined;

    onSubmit(
      {
        ...data,
        installmentCount: isInstallment ? data.installmentCount || 1 : 1,
        dueDates,
        payment: normalizedPayment,
        calendarReminder: normalizedCalendarReminder,
      },
      false,
      { keepOpen }
    );
  };

  const handleFormError = (formErrors: FieldErrors<AccountFormPayload>) => {
    if (formErrors.counterpartyId) {
      counterpartyInputRef.current?.focus();
    } else if (formErrors.amount) {
      amountInputRef.current?.focus();
    }
  };

  const handleFormKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!isSubmitting) {
        keepOpenSubmitRef.current = false;
        formRef.current?.requestSubmit();
      }
    }
  };

  const handleCreateAndNewClick = () => {
    keepOpenSubmitRef.current = true;
    formRef.current?.requestSubmit();
  };

  let currencyFieldLabel: string;
  if (userInputMode === 'total') {
    currencyFieldLabel = isInstallment ? 'Valor Total' : 'Valor';
  } else {
    currencyFieldLabel = 'Valor por Parcela';
  }

  const canOfferLatestAmount =
    !isEditing &&
    Boolean(counterpartyId) &&
    Boolean(selectedCategoryId) &&
    !isFetchingLatestTags &&
    !hasLatestTagsError &&
    latestCategoryAccount?.amount != null;

  const canOfferLatestTags =
    !isEditing &&
    Boolean(counterpartyId) &&
    Boolean(selectedCategoryId) &&
    !isFetchingLatestTags &&
    !hasLatestTagsError &&
    latestTagIds.length > 0;

  const categoryLabelId = `account-form-category-label-${mode}`;
  const showDuplicateDateNotice =
    !isEditing && isDuplicating && !errors.firstDueDate;
  const isDuplicateDatePendingReview =
    showDuplicateDateNotice && !dueDateAdjusted;
  const isDarkMode = theme.palette.mode === 'dark';
  const duplicateReviewColor = isDarkMode ? '#fcd34d' : '#92400e';
  const duplicateReviewBorder = isDarkMode
    ? alpha(theme.palette.warning.light, 0.45)
    : alpha(theme.palette.warning.dark, 0.42);
  const duplicateReviewBg = isDarkMode
    ? alpha(theme.palette.warning.main, 0.12)
    : alpha(theme.palette.warning.main, 0.08);
  const duplicateAdjustedColor = isDarkMode ? '#34d399' : '#047857';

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
              sx: {
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                ...(fullScreen
                  ? { height: '100dvh', maxHeight: '100dvh' }
                  : { maxHeight: '90dvh' }),
              },
            } as Record<string, unknown>
          }
        >
          <form
            ref={formRef}
            onSubmit={handleSubmit(handleFormSubmit, handleFormError)}
            onKeyDown={handleFormKeyDown}
            noValidate
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <DialogTitle
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                flexShrink: 0,
                borderBottom: 1,
                borderColor: 'divider',
                px: { xs: 2, sm: 3 },
                py: 1.25,
              }}
            >
              <Stack
                direction="row"
                spacing={1.25}
                alignItems="center"
                flexWrap="wrap"
                sx={{ minWidth: 0 }}
              >
                <Typography
                  variant="h6"
                  component="span"
                  fontWeight={600}
                  noWrap
                >
                  {isEditing ? copy.editTitle : copy.createTitle}
                </Typography>
                {!isEditing && isDuplicating && (
                  <Chip
                    icon={<ContentCopyIcon sx={{ fontSize: 14 }} />}
                    label="Duplicação"
                    size="small"
                    variant="outlined"
                    sx={{
                      borderColor: duplicateReviewBorder,
                      backgroundColor: duplicateReviewBg,
                      color: duplicateReviewColor,
                      fontWeight: 600,
                      '& .MuiChip-icon': {
                        color: duplicateReviewColor,
                      },
                    }}
                  />
                )}
                {activeOrganizationName && (
                  <Chip
                    icon={<BusinessIcon sx={{ fontSize: 16 }} />}
                    label={activeOrganizationName}
                    size="small"
                    variant="outlined"
                    sx={{ maxWidth: 220 }}
                  />
                )}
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
              sx={{
                flex: 1,
                overflowY: 'auto',
                px: { xs: 2, sm: 3 },
                pb: 2,
                '&&': { pt: 2.5 },
              }}
            >
              <Stack spacing={2}>
                {account && account.settledAmount > 0 && (
                  <Alert severity="warning">
                    Esta conta possui {copy.settlementPlural} no valor de{' '}
                    {formatCurrency(account.settledAmount)}. Não é possível
                    alterar o valor total, parcelamento ou datas de vencimento.
                    Para visualizar o histórico completo, use o botão &quot;
                    {copy.settlementButton}&quot; na lista de contas.
                  </Alert>
                )}

                <Stack spacing={1.5}>
                  <Box
                    sx={{
                      display: 'flex',
                      gap: 1,
                      alignItems: 'flex-start',
                    }}
                  >
                    <Controller
                      name="counterpartyId"
                      control={control}
                      render={({ field }) => (
                        <Autocomplete
                          size="small"
                          sx={{ flexGrow: 1 }}
                          disabled={Boolean(
                            !isEditing && initialDuplicateData?.lockCounterparty
                          )}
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
                              autoFocus={!isEditing && !initialDuplicateData}
                              inputRef={node => {
                                field.ref(node);
                                counterpartyInputRef.current = node;
                              }}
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
                          tabIndex={-1}
                          onClick={() => setQuickCounterpartyOpen(true)}
                          disabled={isSubmitting}
                          sx={{
                            minWidth: 40,
                            minHeight: 40,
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

                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <Controller
                        name="categoryId"
                        control={control}
                        render={({ field }) => (
                          <FormControl fullWidth size="small">
                            <InputLabel id={categoryLabelId}>
                              Categoria
                            </InputLabel>
                            <Select
                              {...field}
                              labelId={categoryLabelId}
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
                                        width: 14,
                                        height: 14,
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
                      <Box aria-live="polite" sx={{ mt: 0.25 }}>
                        {categoryAutoApplied && (
                          <Typography variant="caption" color="text.secondary">
                            Sugerida da última conta
                          </Typography>
                        )}
                      </Box>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                      <Box
                        sx={{
                          display: 'flex',
                          gap: 1,
                          alignItems: 'flex-start',
                        }}
                      >
                        <Controller
                          name="tagIds"
                          control={control}
                          render={({ field }) => (
                            <Autocomplete
                              multiple
                              size="small"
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
                                      backgroundColor:
                                        option.color || '#e0e0e0',
                                      color: getAccessibleTextColor(
                                        option.color
                                      ),
                                    }}
                                  />
                                ))
                              }
                              sx={{ flexGrow: 1 }}
                            />
                          )}
                        />
                        <Tooltip title="Criar nova tag" arrow>
                          <IconButton
                            aria-label="Criar nova tag"
                            tabIndex={-1}
                            onClick={() => setQuickTagOpen(true)}
                            sx={{
                              minWidth: { xs: 44, sm: 40 },
                              minHeight: { xs: 44, sm: 40 },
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
                      </Box>
                      {canOfferLatestTags && (
                        <Box sx={{ mt: 0.75 }}>
                          <Chip
                            size="small"
                            variant={
                              copiedTagSourceKey === currentTagSourceKey
                                ? 'filled'
                                : 'outlined'
                            }
                            color={
                              copiedTagSourceKey === currentTagSourceKey
                                ? 'success'
                                : 'primary'
                            }
                            icon={
                              copiedTagSourceKey === currentTagSourceKey ? (
                                <CheckIcon fontSize="small" />
                              ) : undefined
                            }
                            label={
                              copiedTagSourceKey === currentTagSourceKey
                                ? 'Aplicado'
                                : `Usar últimas tags: ${latestTagNames.join(', ')}`
                            }
                            onClick={copyLatestTags}
                            clickable
                            sx={{
                              maxWidth: '100%',
                              minHeight: { xs: 44, sm: undefined },
                            }}
                          />
                        </Box>
                      )}
                    </Grid>
                  </Grid>
                </Stack>

                <Divider />

                <Stack spacing={1.5}>
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <CurrencyField
                        size="small"
                        label={currencyFieldLabel}
                        fullWidth
                        inputRef={amountInputRef}
                        value={userInputValue}
                        onChange={value => {
                          applyAmountChange(value);
                          setCopiedAmountSourceKey(null);
                        }}
                        disabled={isEditing && hasRecordedSettlements}
                        error={!!errors.amount}
                        helperText={
                          errors.amount?.message || currencyFieldHelperText
                        }
                        InputProps={{
                          endAdornment: !fullScreen &&
                            isInstallment &&
                            (!isEditing || !hasRecordedSettlements) && (
                              <InputAdornment position="end">
                                <Tooltip
                                  title={`Alternar para valor ${userInputMode === 'total' ? 'por parcela' : 'total'}`}
                                  arrow
                                >
                                  <IconButton
                                    size="small"
                                    tabIndex={-1}
                                    aria-label={`Alternar para valor ${userInputMode === 'total' ? 'por parcela' : 'total'}`}
                                    onClick={() => {
                                      const nextMode =
                                        userInputMode === 'total'
                                          ? 'perInstallment'
                                          : 'total';
                                      setUserInputMode(nextMode);
                                      if (userInputValue !== null) {
                                        applyAmountChange(
                                          userInputValue,
                                          nextMode,
                                          isInstallment,
                                          installmentCount
                                        );
                                      }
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
                              </InputAdornment>
                            ),
                        }}
                      />

                      {fullScreen &&
                        isInstallment &&
                        (!isEditing || !hasRecordedSettlements) && (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<SwapHoriz />}
                            onClick={() => {
                              const nextMode =
                                userInputMode === 'total'
                                  ? 'perInstallment'
                                  : 'total';
                              setUserInputMode(nextMode);
                              if (userInputValue !== null) {
                                applyAmountChange(
                                  userInputValue,
                                  nextMode,
                                  isInstallment,
                                  installmentCount
                                );
                              }
                            }}
                            sx={{ mt: 1, minHeight: 44 }}
                          >
                            {userInputMode === 'total'
                              ? 'Informar por parcela'
                              : 'Informar valor total'}
                          </Button>
                        )}

                      {canOfferLatestAmount && (
                        <Box sx={{ mt: 0.75 }}>
                          <Chip
                            size="small"
                            variant={
                              copiedAmountSourceKey === currentTagSourceKey
                                ? 'filled'
                                : 'outlined'
                            }
                            color={
                              copiedAmountSourceKey === currentTagSourceKey
                                ? 'success'
                                : 'primary'
                            }
                            icon={
                              copiedAmountSourceKey === currentTagSourceKey ? (
                                <CheckIcon fontSize="small" />
                              ) : undefined
                            }
                            label={
                              copiedAmountSourceKey === currentTagSourceKey
                                ? 'Aplicado'
                                : `Usar último: ${formatCurrency(latestCategoryAccount!.amount!)}`
                            }
                            onClick={copyLatestAmount}
                            clickable
                            sx={{
                              maxWidth: '100%',
                              minHeight: { xs: 44, sm: undefined },
                            }}
                          />
                        </Box>
                      )}
                    </Grid>

                    <Grid item xs={12} sm={6}>
                      <Controller
                        name="firstDueDate"
                        control={control}
                        render={({ field }) => (
                          <TextField
                            {...field}
                            size="small"
                            inputRef={node => {
                              field.ref(node);
                              firstDueDateInputRef.current = node;
                            }}
                            onChange={event => {
                              field.onChange(event);
                              if (isDuplicating) {
                                setDueDateAdjusted(true);
                              }
                            }}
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
                            sx={
                              isDuplicateDatePendingReview
                                ? {
                                    '& .MuiOutlinedInput-root': {
                                      backgroundColor: duplicateReviewBg,
                                      '& .MuiOutlinedInput-notchedOutline': {
                                        borderColor: duplicateReviewBorder,
                                      },
                                      '&:hover .MuiOutlinedInput-notchedOutline':
                                        {
                                          borderColor:
                                            theme.palette.warning.main,
                                        },
                                      '&.Mui-focused .MuiOutlinedInput-notchedOutline':
                                        {
                                          borderColor:
                                            theme.palette.warning.dark,
                                        },
                                    },
                                    '& .MuiInputLabel-root': {
                                      color: duplicateReviewColor,
                                      '&.Mui-focused': {
                                        color: duplicateReviewColor,
                                      },
                                    },
                                  }
                                : undefined
                            }
                          />
                        )}
                      />

                      <AnimatePresence mode="wait">
                        {showDuplicateDateNotice && (
                          <Box
                            component={motion.div}
                            key={dueDateAdjusted ? 'adjusted' : 'pending'}
                            initial={{ opacity: 0, y: -3 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -2 }}
                            transition={{
                              duration: 0.18,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            role="status"
                            aria-live="polite"
                            sx={
                              dueDateAdjusted
                                ? {
                                    mt: 0.75,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 0.5,
                                    color: duplicateAdjustedColor,
                                  }
                                : {
                                    mt: 0.75,
                                    px: 1.25,
                                    py: 0.75,
                                    borderRadius: 2,
                                    border: 1,
                                    borderColor: duplicateReviewBorder,
                                    backgroundColor: duplicateReviewBg,
                                    color: duplicateReviewColor,
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: 0.75,
                                  }
                            }
                          >
                            {dueDateAdjusted ? (
                              <>
                                <CheckIcon
                                  sx={{ fontSize: 15, flexShrink: 0 }}
                                />
                                <Typography
                                  variant="caption"
                                  fontWeight={500}
                                  sx={{ color: 'inherit', lineHeight: 1.35 }}
                                >
                                  Vencimento ajustado
                                </Typography>
                              </>
                            ) : (
                              <>
                                <EventRepeatIcon
                                  sx={{
                                    fontSize: 16,
                                    mt: '1px',
                                    flexShrink: 0,
                                  }}
                                />
                                <Typography
                                  variant="caption"
                                  sx={{
                                    color: 'inherit',
                                    lineHeight: 1.4,
                                    fontWeight: 500,
                                  }}
                                >
                                  Data definida para hoje — ajuste o vencimento
                                  se necessário.
                                </Typography>
                              </>
                            )}
                          </Box>
                        )}
                      </AnimatePresence>
                    </Grid>
                  </Grid>

                  {!isEditing && (
                    <Stack spacing={1.5}>
                      <Box>
                        <ToggleButtonGroup
                          size="small"
                          exclusive
                          value={isRecurring ? 'recurring' : 'standard'}
                          onChange={handleCreationModeChange}
                          disabled={isSubmitting}
                          aria-label="Tipo de lançamento"
                        >
                          <ToggleButton
                            value="standard"
                            sx={{ px: 2, textTransform: 'none' }}
                          >
                            Única / Parcelada
                          </ToggleButton>
                          <ToggleButton
                            value="recurring"
                            sx={{ px: 2, textTransform: 'none', gap: 0.75 }}
                          >
                            <EventRepeatIcon sx={{ fontSize: 16 }} />
                            Recorrente
                          </ToggleButton>
                        </ToggleButtonGroup>
                      </Box>

                      {isRecurring ? (
                        <RecurrenceConfigSection
                          value={recurrenceConfig}
                          firstDueDate={firstDueDate}
                          amount={amount}
                          disabled={isSubmitting}
                          errorMessage={recurrenceError}
                          onChange={next => {
                            setRecurrenceConfig(next);
                            setRecurrenceDirty(true);
                            setRecurrenceError(null);
                          }}
                        />
                      ) : (
                        <Stack
                          direction="row"
                          spacing={0.75}
                          flexWrap="wrap"
                          useFlexGap
                          alignItems="center"
                        >
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ mr: 0.5 }}
                          >
                            Parcelamento
                          </Typography>
                          {QUICK_INSTALLMENT_OPTIONS.map(option => {
                            const isSelected =
                              !showCustomInstallments &&
                              installmentCount === option;
                            return (
                              <Chip
                                key={option}
                                size="small"
                                label={option === 1 ? 'À vista' : `${option}x`}
                                clickable
                                color={isSelected ? 'primary' : 'default'}
                                variant={isSelected ? 'filled' : 'outlined'}
                                onClick={() =>
                                  handleInstallmentSelection(option)
                                }
                                sx={{ minHeight: 32 }}
                              />
                            );
                          })}
                          <Chip
                            size="small"
                            label="Outro"
                            clickable
                            color={
                              showCustomInstallments ? 'primary' : 'default'
                            }
                            variant={
                              showCustomInstallments ? 'filled' : 'outlined'
                            }
                            onClick={() => {
                              setShowCustomInstallments(true);
                              if (installmentCount <= 1) {
                                handleInstallmentSelection(4);
                                setShowCustomInstallments(true);
                              }
                            }}
                            sx={{ minHeight: 32 }}
                          />
                          {showCustomInstallments && (
                            <TextField
                              label="Parcelas"
                              type="number"
                              size="small"
                              value={installmentCount || ''}
                              onChange={e =>
                                handleCustomInstallmentChange(e.target.value)
                              }
                              inputProps={{ min: 2, max: 120 }}
                              error={!!errors.installmentCount}
                              helperText={errors.installmentCount?.message}
                              sx={{ width: 100 }}
                            />
                          )}
                        </Stack>
                      )}
                    </Stack>
                  )}

                  {!isRecurring &&
                    isInstallment &&
                    installmentPreview.length > 1 && (
                      <InstallmentPreviewCompact
                        installmentCount={installmentCount}
                        amount={amount}
                        installmentPreview={installmentPreview}
                        expanded={scheduleExpanded}
                        onToggleExpanded={() =>
                          setScheduleExpanded(prev => !prev)
                        }
                      />
                    )}

                  {!isEditing &&
                    isRecurring &&
                    googleCalendarStatus?.connected && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', pt: 0.25 }}
                      >
                        Lembretes no Google Calendar podem ser ativados na
                        listagem após criar a recorrência.
                      </Typography>
                    )}

                  {!isEditing && !isRecurring && (
                    <CalendarReminderSection
                      statusData={googleCalendarStatus}
                      value={calendarReminderState}
                      onChange={handleCalendarReminderChange}
                      pendingInstallmentsCount={pendingInstallmentsForReminder}
                      allInstallmentsSettled={allInstallmentsSettledOnCreate}
                      disabled={isSubmitting}
                      submissionError={calendarReminderError}
                      onDismissError={onClearCalendarReminderError}
                    />
                  )}
                </Stack>

                <Divider />

                <Stack spacing={1.25}>
                  {!notesExpanded ? (
                    <Box>
                      <Button
                        size="small"
                        variant="text"
                        startIcon={<NotesIcon />}
                        onClick={() => setNotesExpanded(true)}
                        sx={{ minHeight: 36 }}
                      >
                        + Adicionar observação
                      </Button>
                    </Box>
                  ) : (
                    <Controller
                      name="notes"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          size="small"
                          label="Observações"
                          fullWidth
                          multiline
                          rows={2}
                          placeholder="Informações adicionais sobre esta conta..."
                        />
                      )}
                    />
                  )}

                  {!isEditing && !isRecurring && (
                    <InlinePaymentForm
                      control={control}
                      watch={watch}
                      errors={errors}
                      installmentPreview={installmentPreview}
                      accountType={mode}
                      enabled={paymentEnabled}
                      onEnabledChange={setPaymentEnabled}
                    />
                  )}
                </Stack>
              </Stack>
            </DialogContent>

            <Box sx={{ flexShrink: 0 }}>
              <AccountFormSummaryBar
                amount={amount}
                isInstallment={isInstallment}
                installmentCount={installmentCount}
                isRecurring={isRecurring}
                recurrenceConfig={recurrenceConfig}
                firstDueDate={firstDueDate}
                paymentEnabled={paymentEnabled}
                selectedInstallmentNumbers={selectedPaymentInstallments}
                paymentMethod={selectedPaymentMethod}
                mode={mode}
              />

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
                        flexWrap: 'wrap',
                        '& .MuiButton-root': {
                          minHeight: 44,
                        },
                      }
                    : {
                        borderTop: 1,
                        borderColor: 'divider',
                        px: 3,
                        py: 1.25,
                        gap: 1,
                      }
                }
              >
                <Button onClick={handleClose} disabled={isSubmitting}>
                  Cancelar
                </Button>
                {!isEditing && (
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={handleCreateAndNewClick}
                    disabled={isSubmitting}
                  >
                    Criar e nova
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="contained"
                  disabled={isSubmitting}
                  startIcon={
                    isSubmitting ? (
                      <CircularProgress size={16} color="inherit" />
                    ) : null
                  }
                >
                  {isSubmitting
                    ? isRecurring
                      ? 'Gerando contas recorrentes...'
                      : isEditing
                        ? 'Salvando...'
                        : 'Criando...'
                    : isEditing
                      ? 'Salvar'
                      : isRecurring
                        ? 'Criar recorrência'
                        : 'Criar'}
                </Button>
              </DialogActions>
            </Box>
          </form>
        </Dialog>
      )}

      <QuickCreateCategory
        key="quick-create-category"
        open={quickCategoryOpen}
        type={copy.categoryType}
        onClose={() => setQuickCategoryOpen(false)}
        onCreated={category => {
          setCategoryManuallyChanged(true);
          setCategoryAutoApplied(false);
          setValue('categoryId', category.id, { shouldDirty: true });
        }}
      />

      <QuickCreateTag
        key="quick-create-tag"
        open={quickTagOpen}
        onClose={() => setQuickTagOpen(false)}
        onCreated={tag => {
          const currentTags = watch('tagIds') || [];
          setValue('tagIds', [...currentTags, tag.id], { shouldDirty: true });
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
