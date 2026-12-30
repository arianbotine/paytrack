import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Button,
  IconButton,
  Chip,
  Tooltip,
  Typography,
  CircularProgress,
  Collapse,
  LinearProgress,
  Card,
  CardHeader,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  useMediaQuery,
  useTheme,
  TextField,
  Popover,
  Checkbox,
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PaymentIcon from '@mui/icons-material/Payment';
import HistoryIcon from '@mui/icons-material/History';
import ExpandMoreIcon from '@mui/icons-material/KeyboardArrowDown';
import ExpandLessIcon from '@mui/icons-material/KeyboardArrowUp';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import EditNoteIcon from '@mui/icons-material/EditNote';
import CommentIcon from '@mui/icons-material/Comment';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import ListAltIcon from '@mui/icons-material/ListAlt';
import AddIcon from '@mui/icons-material/Add';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganizationSettings } from '../../features/organization/hooks/useOrganizationSettings';
import { StatusChip } from './StatusChip';
import { TableSkeleton, MobileAccountCardsSkeleton } from './TableSkeleton';
import { EmptyState } from './EmptyState';
import { CurrencyField } from './CurrencyField';
import { MobileInstallmentCard } from './MobileInstallmentCard';
import { MobileAccountCardActions } from './MobileAccountCardActions';
import { formatLocalDate } from '../utils/dateUtils';
import { formatCurrency } from '../utils/currencyUtils';
import { computeInstallmentProgress } from '../utils/installmentUtils';
import type { AccountSortBy, AccountSortOrder } from '../hooks/useAccounts';
import type { BatchSelectableItem } from '../utils/batchSelection';
import type {
  CalendarReminderSummary,
  GoogleCalendarStatusResponse,
} from '../../features/integrations/services/integrationsService';
import { InstallmentCalendarBadge } from '../../features/integrations/components/InstallmentCalendarBadge';
import { AccountCalendarBadge } from '../../features/integrations/components/AccountCalendarBadge';
import {
  deriveAccountCalendarState,
  getAccountCalendarMenuAction,
  getAccountCalendarRemoveAction,
} from '../../features/integrations/utils/accountCalendarState';
import {
  groupAccountsByRecurrence,
  type AccountRecurrenceSummary,
} from '../utils/recurrenceUtils';
import {
  RecurrenceDesktopGroupRow,
  RecurrenceMobileGroupCard,
} from './RecurrenceGroupRow';

export interface TableInstallmentLineItem {
  id: string;
  description: string;
  amount: number;
}

export interface TableAccountInstallment {
  id: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  dueDate: string;
  status: 'PENDING' | 'PAID' | 'PARTIAL';
  notes?: string;
  tags?: Array<{ tag: { id: string; name: string; color?: string } }>;
  isOverdue?: boolean;
  lineItems?: TableInstallmentLineItem[];
  lineItemsCount?: number;
  calendarReminder?: CalendarReminderSummary;
}

export interface TableAccountRecord<
  TInstallment extends TableAccountInstallment,
> {
  id: string;
  amount: number;
  nextUnpaidDueDate: string | null;
  nextUnpaidAmount: number | null;
  status: 'PENDING' | 'PAID' | 'PARTIAL';
  category?: { id: string; name: string; color?: string };
  tags: Array<{ tag: { id: string; name: string; color?: string } }>;
  installments: TInstallment[];
  recurrence?: AccountRecurrenceSummary | null;
  recurrenceOccurrenceIndex?: number | null;
  appointment?: {
    id: string;
    startsAt: string;
    endsAt: string;
    status: string;
  } | null;
  appointmentSeries?: {
    id: string;
    weekdays: number[];
    startTime: string;
    durationMinutes: number;
    startDate: string;
    endDate?: string | null;
    plannedOccurrences: number;
    billingMode: string;
  } | null;
}

function AccountAppointmentOriginBadge({
  appointment,
  appointmentSeries,
  schedulingEnabled,
  onNavigate,
}: Readonly<{
  appointment?: {
    id: string;
    startsAt: string;
    endsAt: string;
    status: string;
  } | null;
  appointmentSeries?: {
    id: string;
    weekdays: number[];
    startTime: string;
    durationMinutes: number;
    startDate: string;
    endDate?: string | null;
    plannedOccurrences: number;
    billingMode: string;
  } | null;
  schedulingEnabled: boolean;
  onNavigate: (path: string) => void;
}>) {
  if (appointment) {
    const startDate = new Date(appointment.startsAt);
    const formatted = format(startDate, "dd/MM/yyyy 'às' HH:mm");
    const targetPath = `/appointments?appointmentId=${appointment.id}&date=${format(
      startDate,
      'yyyy-MM-dd'
    )}`;

    return (
      <Tooltip
        title={
          schedulingEnabled
            ? `Originada do agendamento em ${formatted} — clique para abrir`
            : `Originada do agendamento em ${formatted}`
        }
      >
        <Chip
          icon={<CalendarMonthIcon sx={{ fontSize: 14 }} />}
          label="Agendamento"
          size="small"
          color="primary"
          variant="outlined"
          onClick={
            schedulingEnabled
              ? e => {
                  e.stopPropagation();
                  onNavigate(targetPath);
                }
              : undefined
          }
          sx={{
            height: 22,
            fontSize: '0.7rem',
            cursor: schedulingEnabled ? 'pointer' : 'default',
          }}
        />
      </Tooltip>
    );
  }

  if (appointmentSeries) {
    const dateParam = appointmentSeries.startDate.slice(0, 10);
    const targetPath = `/appointments?date=${dateParam}`;
    const summaryText = `Série de ${appointmentSeries.plannedOccurrences} sessões (${appointmentSeries.startTime})`;

    return (
      <Tooltip
        title={
          schedulingEnabled
            ? `Originada da ${summaryText} — clique para abrir a Agenda`
            : `Originada da ${summaryText}`
        }
      >
        <Chip
          icon={<CalendarMonthIcon sx={{ fontSize: 14 }} />}
          label={`Série Agenda (${appointmentSeries.plannedOccurrences})`}
          size="small"
          color="primary"
          variant="outlined"
          onClick={
            schedulingEnabled
              ? e => {
                  e.stopPropagation();
                  onNavigate(targetPath);
                }
              : undefined
          }
          sx={{
            height: 22,
            fontSize: '0.7rem',
            cursor: schedulingEnabled ? 'pointer' : 'default',
          }}
        />
      </Tooltip>
    );
  }

  return null;
}

interface InlineEditActionButtonsProps {
  saveAriaLabel: string;
  cancelAriaLabel: string;
  isSaving: boolean;
  onSave: () => void;
  onCancel: () => void;
}

function InlineEditActionButtons({
  saveAriaLabel,
  cancelAriaLabel,
  isSaving,
  onSave,
  onCancel,
}: Readonly<InlineEditActionButtonsProps>) {
  return (
    <>
      <Tooltip title="Salvar">
        <span>
          <IconButton
            size="small"
            color="success"
            aria-label={saveAriaLabel}
            disabled={isSaving}
            onClick={onSave}
          >
            {isSaving ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <CheckIcon fontSize="small" />
            )}
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Cancelar">
        <span>
          <IconButton
            size="small"
            color="error"
            aria-label={cancelAriaLabel}
            disabled={isSaving}
            onClick={onCancel}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </>
  );
}

interface AccountsTableProps<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
> {
  mode: 'payable' | 'receivable';
  accounts: TAccount[];
  isLoading: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  getCounterpartyName: (account: TAccount) => string;
  getAccountSettledAmount: (account: TAccount) => number;
  getInstallmentSettledAmount: (installment: TInstallment) => number;
  onEdit: (account: TAccount) => void;
  onDelete: (account: TAccount) => void;
  onPayment: (item: TAccount | TInstallment) => void;
  onViewPayments?: (account: TAccount) => void;
  onDeleteInstallment?: (account: TAccount, installment: TInstallment) => void;
  onEditInstallment?: (account: TAccount, installment: TInstallment) => void;
  onAppendInstallments?: (account: TAccount) => void;
  onUpdateInstallment?: (
    account: TAccount,
    installment: TInstallment,
    newAmount: number
  ) => Promise<unknown> | void;
  onUpdateInstallmentDueDate?: (
    account: TAccount,
    installment: TInstallment,
    newDueDate: string
  ) => Promise<unknown> | void;
  focusedAccountId?: string | null;
  focusedInstallmentId?: string | null;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canRegisterPayment?: boolean;
  canManageInstallments?: boolean;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  onCreateAccount?: () => void;
  sortBy?: AccountSortBy;
  sortOrder?: AccountSortOrder;
  onSortChange?: (sortBy: AccountSortBy) => void;
  onDuplicate?: (account: TAccount) => void;
  selectedBatchIds?: ReadonlySet<string>;
  onToggleBatchSelect?: (item: BatchSelectableItem) => void;
  calendarStatus?: GoogleCalendarStatusResponse;
  onAddCalendarReminder?: (account: TAccount) => void;
  onRemoveCalendarReminder?: (
    account: TAccount,
    removableCount: number
  ) => void;
  onCancelRecurrence?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onDeleteRecurrence?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onSubscribeRecurrenceCalendar?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string,
    eligibleFutureCount: number
  ) => void;
  onUnsubscribeRecurrenceCalendar?: (
    recurrence: AccountRecurrenceSummary,
    counterpartyName: string
  ) => void;
  onSyncRecurrenceCalendarPending?: (recurrenceId: string) => void;
  syncingRecurrenceId?: string | null;
}

const MotionTableRow = motion.create(TableRow);

const MODE_COPY = {
  payable: {
    emptyTitle: 'Nenhuma conta a pagar',
    emptyDescription: 'Crie sua primeira conta a pagar para começar',
    counterpartyColumn: 'Fornecedor & Identificação',
    settledColumn: 'Pago',
    progressLabel: 'parcelas pagas',
    viewSettlementsTooltip: 'Ver pagamentos',
    registerSettlementTooltip: 'Registrar pagamento',
  },
  receivable: {
    emptyTitle: 'Nenhuma conta a receber',
    emptyDescription: 'Crie sua primeira conta a receber para começar',
    counterpartyColumn: 'Cliente & Identificação',
    settledColumn: 'Recebido',
    progressLabel: 'parcelas recebidas',
    viewSettlementsTooltip: 'Ver recebimentos',
    registerSettlementTooltip: 'Registrar recebimento',
  },
};

function getInstallmentTextColor(
  installmentNumber: number,
  totalInstallments: number
): string {
  if (installmentNumber === 1) return 'primary.main';
  if (installmentNumber === totalInstallments) return 'success.main';
  return 'text.primary';
}

function getNextOpenInstallment<TInstallment extends TableAccountInstallment>(
  installments: TInstallment[]
): TInstallment | undefined {
  return [...installments]
    .sort((a, b) => a.installmentNumber - b.installmentNumber)
    .find(installment => installment.status !== 'PAID');
}

export function AccountsTable<
  TAccount extends TableAccountRecord<TInstallment>,
  TInstallment extends TableAccountInstallment,
>({
  mode,
  accounts,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  getCounterpartyName,
  getAccountSettledAmount,
  getInstallmentSettledAmount,
  onEdit,
  onDelete,
  onPayment,
  onViewPayments,
  onDeleteInstallment,
  onEditInstallment,
  onAppendInstallments,
  onUpdateInstallment,
  onUpdateInstallmentDueDate,
  focusedAccountId,
  focusedInstallmentId,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canRegisterPayment = true,
  canManageInstallments = true,
  hasActiveFilters = false,
  onClearFilters,
  onCreateAccount,
  sortBy,
  sortOrder = 'asc',
  onSortChange,
  onDuplicate,
  selectedBatchIds,
  onToggleBatchSelect,
  calendarStatus,
  onAddCalendarReminder,
  onRemoveCalendarReminder,
  onCancelRecurrence,
  onDeleteRecurrence,
  onSubscribeRecurrenceCalendar,
  onUnsubscribeRecurrenceCalendar,
  onSyncRecurrenceCalendarPending,
  syncingRecurrenceId,
}: AccountsTableProps<TAccount, TInstallment>) {
  const groupedEntries = React.useMemo(
    () => groupAccountsByRecurrence(accounts),
    [accounts]
  );
  const copy = MODE_COPY[mode];
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { data: orgSettings } = useOrganizationSettings();
  const schedulingEnabled = Boolean(orgSettings?.schedulingEnabled);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [mobileSelectionMode, setMobileSelectionMode] = useState(false);
  const scrolledFocusKeyRef = useRef<string | null>(null);
  const [activeInlineEdit, setActiveInlineEdit] = useState<{
    installmentId: string;
    field: 'amount' | 'dueDate';
  } | null>(null);
  const [editAmount, setEditAmount] = useState<number | null>(null);
  const [editDueDate, setEditDueDate] = useState<string>('');
  const [inlineEditError, setInlineEditError] = useState<string | null>(null);
  const [isSavingInline, setIsSavingInline] = useState(false);
  const [detailPopover, setDetailPopover] = useState<{
    anchorEl: HTMLElement;
    title: string;
    content: React.ReactNode;
  } | null>(null);
  const [rowMenuState, setRowMenuState] = useState<{
    anchorEl: HTMLElement;
    account: TAccount;
  } | null>(null);

  const showBatchColumn = Boolean(
    (canRegisterPayment || onAddCalendarReminder) && onToggleBatchSelect
  );
  const desktopColumnCount = showBatchColumn ? 7 : 6;

  const openRowMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    account: TAccount
  ) => {
    setRowMenuState({ anchorEl: event.currentTarget, account });
  };

  const closeRowMenu = () => {
    setRowMenuState(null);
  };

  const openDetailPopover = (
    event: React.MouseEvent<HTMLElement>,
    title: string,
    content: React.ReactNode
  ) => {
    setDetailPopover({ anchorEl: event.currentTarget, title, content });
  };

  const closeDetailPopover = () => {
    setDetailPopover(null);
  };

  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusedAccountId) {
      scrolledFocusKeyRef.current = null;
      return;
    }

    const matchingAccount = accounts.find(
      account => account.id === focusedAccountId
    );
    if (!matchingAccount) return;

    setExpandedRows(prev => {
      if (prev.has(focusedAccountId)) return prev;
      const next = new Set(prev);
      next.add(focusedAccountId);
      return next;
    });

    const focusKey = `${focusedAccountId}:${focusedInstallmentId ?? ''}`;
    if (scrolledFocusKeyRef.current === focusKey) return;
    scrolledFocusKeyRef.current = focusKey;

    const timer = window.setTimeout(() => {
      const targetSelector = focusedInstallmentId
        ? `[data-installment-id="${focusedInstallmentId}"]`
        : `[data-account-id="${focusedAccountId}"]`;
      const targetEl = document.querySelector(targetSelector);
      if (targetEl instanceof HTMLElement) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [accounts, focusedAccountId, focusedInstallmentId]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          onLoadMore?.();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  const toggleRow = (id: string) => {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const hasInstallments = (account: TAccount) =>
    account.installments && account.installments.length > 0;

  const hasOpenInstallment = (account: TAccount): boolean =>
    account.status !== 'PAID' &&
    account.installments.some(
      installment =>
        installment.status !== 'PAID' &&
        installment.amount > getInstallmentSettledAmount(installment)
    );

  const handleStartEdit = (installment: TInstallment) => {
    setActiveInlineEdit({ installmentId: installment.id, field: 'amount' });
    setEditAmount(installment.amount);
    setEditDueDate('');
    setInlineEditError(null);
  };

  const handleCancelEdit = () => {
    if (isSavingInline) return;
    setActiveInlineEdit(null);
    setEditAmount(null);
    setEditDueDate('');
    setInlineEditError(null);
  };

  const handleSaveEdit = async (
    account: TAccount,
    installment: TInstallment
  ) => {
    if (!onUpdateInstallment || isSavingInline) return;
    if (editAmount === null || Number.isNaN(editAmount) || editAmount <= 0) {
      setInlineEditError('Informe um valor maior que zero.');
      return;
    }

    setInlineEditError(null);
    setIsSavingInline(true);
    try {
      await Promise.resolve(
        onUpdateInstallment(account, installment, editAmount)
      );
      setActiveInlineEdit(null);
      setEditAmount(null);
      setInlineEditError(null);
    } catch {
      setInlineEditError('Não foi possível salvar o valor. Tente novamente.');
    } finally {
      setIsSavingInline(false);
    }
  };

  const handleStartEditDueDate = (installment: TInstallment) => {
    setActiveInlineEdit({ installmentId: installment.id, field: 'dueDate' });
    setEditDueDate(installment.dueDate);
    setEditAmount(null);
    setInlineEditError(null);
  };

  const handleSaveEditDueDate = async (
    account: TAccount,
    installment: TInstallment
  ) => {
    if (!onUpdateInstallmentDueDate || isSavingInline) return;
    if (!editDueDate || editDueDate.trim() === '') {
      setInlineEditError('Informe uma data de vencimento válida.');
      return;
    }
    if (editDueDate === installment.dueDate) {
      setActiveInlineEdit(null);
      setEditDueDate('');
      setInlineEditError(null);
      return;
    }

    setInlineEditError(null);
    setIsSavingInline(true);
    try {
      await Promise.resolve(
        onUpdateInstallmentDueDate(account, installment, editDueDate)
      );
      setActiveInlineEdit(null);
      setEditDueDate('');
      setInlineEditError(null);
    } catch {
      setInlineEditError('Não foi possível salvar a data. Tente novamente.');
    } finally {
      setIsSavingInline(false);
    }
  };

  const renderEmptyState = () => {
    if (hasActiveFilters) {
      return (
        <EmptyState
          variant="no-results"
          title="Nenhuma conta encontrada"
          description="Nenhum registro corresponde aos filtros aplicados."
          actionLabel={onClearFilters ? 'Limpar filtros' : undefined}
          onAction={onClearFilters}
        />
      );
    }

    return (
      <EmptyState
        variant="empty"
        title={copy.emptyTitle}
        description={copy.emptyDescription}
        actionLabel={canCreate && onCreateAccount ? 'Nova Conta' : undefined}
        onAction={canCreate ? onCreateAccount : undefined}
      />
    );
  };

  const renderMobileContent = () => {
    if (isLoading) {
      return <MobileAccountCardsSkeleton />;
    }
    if (accounts.length === 0) {
      return <Paper sx={{ p: 4 }}>{renderEmptyState()}</Paper>;
    }
    const effectiveSelectionMode =
      mobileSelectionMode || (selectedBatchIds?.size ?? 0) > 0;

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {showBatchColumn && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            <Typography variant="body2" color="text.secondary">
              {effectiveSelectionMode
                ? 'Toque nas contas para selecionar'
                : `${accounts.length} ${accounts.length === 1 ? 'conta' : 'contas'}`}
            </Typography>
            <Button
              size="small"
              variant={effectiveSelectionMode ? 'contained' : 'outlined'}
              onClick={() => setMobileSelectionMode(prev => !prev)}
              sx={{ minHeight: 40, textTransform: 'none', fontWeight: 600 }}
            >
              {effectiveSelectionMode ? 'Concluir' : 'Selecionar'}
            </Button>
          </Box>
        )}
        <AnimatePresence mode="popLayout">
          {groupedEntries.map(entry => {
            if (entry.kind === 'recurrence') {
              return (
                <RecurrenceMobileGroupCard
                  key={entry.key}
                  mode={mode}
                  recurrence={entry.recurrence}
                  accounts={entry.accounts}
                  representative={entry.representative}
                  nextOpenAccount={entry.nextOpenAccount}
                  paidInView={entry.paidInView}
                  pendingInView={entry.pendingInView}
                  getCounterpartyName={getCounterpartyName}
                  getAccountSettledAmount={getAccountSettledAmount}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  canRegisterPayment={canRegisterPayment}
                  onPayment={onPayment}
                  onViewPayments={onViewPayments}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onCancelRecurrence={onCancelRecurrence}
                  onDeleteRecurrence={onDeleteRecurrence}
                  calendarStatus={calendarStatus}
                  onSubscribeRecurrenceCalendar={onSubscribeRecurrenceCalendar}
                  onUnsubscribeRecurrenceCalendar={
                    onUnsubscribeRecurrenceCalendar
                  }
                  onSyncRecurrenceCalendarPending={
                    onSyncRecurrenceCalendarPending
                  }
                  syncingRecurrenceId={syncingRecurrenceId}
                />
              );
            }
            const account = entry.account;
            const counterpartyName = getCounterpartyName(account);
            const installments = account.installments || [];
            const progress = hasInstallments(account)
              ? computeInstallmentProgress(installments)
              : null;
            const nextOpenInstallment = getNextOpenInstallment(installments);
            const nextOpenRemaining = nextOpenInstallment
              ? Math.max(
                  0,
                  Math.round(
                    (nextOpenInstallment.amount -
                      getInstallmentSettledAmount(nextOpenInstallment)) *
                      100
                  ) / 100
                )
              : 0;
            const canBatchSelect = Boolean(
              nextOpenInstallment && nextOpenRemaining > 0
            );
            const isBatchSelected = Boolean(
              nextOpenInstallment &&
                selectedBatchIds?.has(nextOpenInstallment.id)
            );
            const hasOverdueInstallment = installments.some(
              inst => inst.isOverdue && inst.status !== 'PAID'
            );
            const calendarState = deriveAccountCalendarState(
              installments,
              calendarStatus
            );
            const calendarMenuAction = getAccountCalendarMenuAction(
              calendarState,
              calendarStatus
            );
            const calendarSecondaryRemoveAction =
              calendarMenuAction?.action !== 'remove'
                ? getAccountCalendarRemoveAction(calendarState, calendarStatus)
                : null;
            const calendarActionHandler =
              calendarMenuAction && !calendarMenuAction.disabled
                ? calendarMenuAction.action === 'schedule'
                  ? onAddCalendarReminder
                    ? () => onAddCalendarReminder(account)
                    : undefined
                  : calendarMenuAction.action === 'remove'
                    ? onRemoveCalendarReminder
                      ? () =>
                          onRemoveCalendarReminder(
                            account,
                            calendarState.removableCount
                          )
                      : undefined
                    : () => navigate('/integrations')
                : undefined;

            return (
              <motion.div
                key={account.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.18 }}
              >
                <Card
                  sx={
                    isBatchSelected
                      ? {
                          border: 1,
                          borderColor: 'primary.main',
                        }
                      : undefined
                  }
                >
                  <CardHeader
                    sx={{ pb: 1 }}
                    title={
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                          minWidth: 0,
                        }}
                      >
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.75,
                            minWidth: 0,
                          }}
                        >
                          {showBatchColumn &&
                            effectiveSelectionMode &&
                            canBatchSelect &&
                            nextOpenInstallment &&
                            onToggleBatchSelect && (
                              <Checkbox
                                checked={isBatchSelected}
                                onChange={() =>
                                  onToggleBatchSelect({
                                    accountId: account.id,
                                    installmentId: nextOpenInstallment.id,
                                    installmentNumber:
                                      nextOpenInstallment.installmentNumber,
                                    totalInstallments: installments.length,
                                    counterpartyName,
                                    dueDate: nextOpenInstallment.dueDate,
                                    remainingAmount: nextOpenRemaining,
                                  })
                                }
                                inputProps={{
                                  'aria-label': `Selecionar ${counterpartyName} para ação em lote`,
                                }}
                                sx={{
                                  p: 1,
                                  ml: -1,
                                  minWidth: 44,
                                  minHeight: 44,
                                  flexShrink: 0,
                                }}
                              />
                            )}
                          <Typography
                            variant="subtitle1"
                            fontWeight={600}
                            sx={{ minWidth: 0 }}
                          >
                            {counterpartyName}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <AccountAppointmentOriginBadge
                            appointment={account.appointment}
                            appointmentSeries={
                              account.appointmentSeries ??
                              account.recurrence?.appointmentSeries
                            }
                            schedulingEnabled={schedulingEnabled}
                            onNavigate={navigate}
                          />
                          <AccountCalendarBadge state={calendarState} />
                        </Box>
                      </Box>
                    }
                    subheader={
                      <Box sx={{ mt: 1 }}>
                        {(account.category || account.tags.length > 0) && (
                          <Box
                            sx={{
                              display: 'flex',
                              gap: 0.75,
                              alignItems: 'center',
                              flexWrap: 'wrap',
                            }}
                          >
                            {account.category && (
                              <Chip
                                label={account.category.name}
                                size="small"
                                sx={{
                                  bgcolor: account.category.color,
                                  color: 'white',
                                  fontWeight: 500,
                                }}
                              />
                            )}
                            {account.tags.map(({ tag }) => (
                              <Chip
                                key={tag.id}
                                label={tag.name}
                                size="small"
                                variant="outlined"
                                sx={{
                                  borderColor: tag.color,
                                  color: tag.color,
                                }}
                              />
                            ))}
                          </Box>
                        )}
                        <Typography
                          variant="body2"
                          color={
                            hasOverdueInstallment
                              ? 'error.main'
                              : 'text.secondary'
                          }
                          fontWeight={hasOverdueInstallment ? 500 : 400}
                          sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}
                        >
                          Vencimento:{' '}
                          {account.nextUnpaidDueDate
                            ? formatLocalDate(account.nextUnpaidDueDate)
                            : '-'}
                        </Typography>
                        <Box
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 1,
                            mt: 1,
                            alignItems: 'center',
                            flexWrap: 'wrap',
                          }}
                        >
                          {account.nextUnpaidAmount !== null &&
                          account.nextUnpaidAmount !== account.amount ? (
                            <Box>
                              <Typography
                                variant="h6"
                                color="primary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {formatCurrency(account.nextUnpaidAmount)}
                              </Typography>
                              <Typography
                                variant="caption"
                                sx={{
                                  color: 'text.secondary',
                                  display: 'block',
                                  mt: -0.5,
                                  fontWeight: 500,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                Total: {formatCurrency(account.amount)}
                              </Typography>
                            </Box>
                          ) : (
                            <Typography
                              variant="h6"
                              color="primary"
                              sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {formatCurrency(account.amount)}
                            </Typography>
                          )}
                          <StatusChip
                            status={account.status}
                            type={mode}
                            isOverdue={hasOverdueInstallment}
                          />
                        </Box>
                        {hasInstallments(account) && progress && (
                          <Box sx={{ mt: 1.5 }}>
                            <Box
                              sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                mb: 0.5,
                              }}
                            >
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {progress.paidCount}/{progress.totalCount}{' '}
                                {copy.progressLabel}
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {progress.percentage}%
                              </Typography>
                            </Box>
                            <LinearProgress
                              variant="determinate"
                              value={progress.percentage}
                              sx={{ height: 6, borderRadius: 1 }}
                            />
                          </Box>
                        )}
                      </Box>
                    }
                  />

                  <MobileAccountCardActions
                    accountType={mode}
                    entityName={counterpartyName}
                    accountStatus={account.status}
                    settledAmount={getAccountSettledAmount(account)}
                    totalInstallments={installments.length}
                    nextOpenInstallmentNumber={
                      nextOpenInstallment?.installmentNumber
                    }
                    calendarLabel={calendarMenuAction?.label}
                    calendarHelperText={calendarMenuAction?.helperText}
                    calendarDisabled={calendarMenuAction?.disabled}
                    calendarColor={calendarMenuAction?.color}
                    calendarIconVariant={
                      calendarMenuAction?.action === 'reconnect' ||
                      calendarMenuAction?.action === 'remove' ||
                      calendarMenuAction?.disabled
                        ? 'busy'
                        : 'available'
                    }
                    onPrimaryPayment={
                      canRegisterPayment
                        ? nextOpenInstallment
                          ? () => onPayment(nextOpenInstallment)
                          : account.status !== 'PAID'
                            ? () => onPayment(account)
                            : undefined
                        : undefined
                    }
                    onAddCalendarReminder={calendarActionHandler}
                    calendarRemoveLabel={calendarSecondaryRemoveAction?.label}
                    calendarRemoveHelperText={
                      calendarSecondaryRemoveAction?.helperText
                    }
                    onRemoveCalendarReminder={
                      calendarSecondaryRemoveAction && onRemoveCalendarReminder
                        ? () =>
                            onRemoveCalendarReminder(
                              account,
                              calendarState.removableCount
                            )
                        : undefined
                    }
                    onEdit={canEdit ? () => onEdit(account) : undefined}
                    onViewPayments={
                      onViewPayments ? () => onViewPayments(account) : undefined
                    }
                    onDelete={canDelete ? () => onDelete(account) : undefined}
                  />

                  {hasInstallments(account) && (
                    <Accordion
                      disableGutters
                      elevation={0}
                      expanded={expandedRows.has(account.id)}
                      onChange={() => toggleRow(account.id)}
                    >
                      <AccordionSummary
                        expandIcon={<ExpandMoreIcon />}
                        sx={{ minHeight: 48 }}
                      >
                        <Typography variant="body2" fontWeight={600}>
                          Ver Parcelas ({installments.length})
                        </Typography>
                      </AccordionSummary>
                      <AccordionDetails
                        sx={{ px: { xs: 1.5, sm: 2 }, pt: 0.5, pb: 1.5 }}
                      >
                        {canManageInstallments &&
                          onAppendInstallments &&
                          hasOpenInstallment(account) && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<AddIcon />}
                              onClick={() => onAppendInstallments(account)}
                              sx={{ mb: 1.5, minHeight: 40 }}
                              fullWidth
                            >
                              Adicionar parcelas
                            </Button>
                          )}
                        {installments.map(installment => {
                          const isFocusedInstallment =
                            focusedInstallmentId === installment.id;
                          return (
                            <Box
                              key={installment.id}
                              data-installment-id={installment.id}
                              data-focused={
                                isFocusedInstallment ? 'true' : undefined
                              }
                              sx={
                                isFocusedInstallment
                                  ? {
                                      borderRadius: 2,
                                      outline: 2,
                                      outlineColor: 'primary.main',
                                      outlineOffset: 1,
                                      bgcolor: 'primary.lighter',
                                      mb: 1,
                                    }
                                  : undefined
                              }
                            >
                              <MobileInstallmentCard
                                accountType={mode}
                                installment={{
                                  id: installment.id,
                                  installmentNumber:
                                    installment.installmentNumber,
                                  amount: installment.amount,
                                  settledAmount:
                                    getInstallmentSettledAmount(installment),
                                  dueDate: installment.dueDate,
                                  status: installment.status,
                                  isOverdue: installment.isOverdue,
                                  notes: installment.notes,
                                  tags: installment.tags,
                                  lineItemsCount: installment.lineItemsCount,
                                  calendarReminder:
                                    installment.calendarReminder,
                                }}
                                totalInstallments={installments.length}
                                onPayment={
                                  canRegisterPayment
                                    ? () => onPayment(installment)
                                    : undefined
                                }
                                onEdit={
                                  canManageInstallments && onEditInstallment
                                    ? () =>
                                        onEditInstallment(account, installment)
                                    : undefined
                                }
                                onViewPayments={
                                  onViewPayments
                                    ? () => onViewPayments(account)
                                    : undefined
                                }
                                onDelete={
                                  canManageInstallments && onDeleteInstallment
                                    ? () =>
                                        onDeleteInstallment(
                                          account,
                                          installment
                                        )
                                    : undefined
                                }
                              />
                            </Box>
                          );
                        })}
                      </AccordionDetails>
                    </Accordion>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </Box>
    );
  };

  return (
    <Box>
      {isMobile ? (
        <Box>{renderMobileContent()}</Box>
      ) : (
        <TableContainer
          component={Paper}
          sx={{ borderRadius: 2, overflowX: 'auto' }}
        >
          <Table>
            <TableHead>
              <TableRow>
                {showBatchColumn && <TableCell width={44} padding="checkbox" />}
                <TableCell width={48} />
                <TableCell>
                  {onSortChange ? (
                    <TableSortLabel
                      active={sortBy === 'counterparty'}
                      direction={sortBy === 'counterparty' ? sortOrder : 'asc'}
                      onClick={() => onSortChange('counterparty')}
                    >
                      {copy.counterpartyColumn}
                    </TableSortLabel>
                  ) : (
                    copy.counterpartyColumn
                  )}
                </TableCell>
                <TableCell align="right">
                  {onSortChange ? (
                    <TableSortLabel
                      active={sortBy === 'amount'}
                      direction={sortBy === 'amount' ? sortOrder : 'desc'}
                      onClick={() => onSortChange('amount')}
                    >
                      Valor
                    </TableSortLabel>
                  ) : (
                    'Valor'
                  )}
                </TableCell>
                <TableCell>
                  {onSortChange ? (
                    <TableSortLabel
                      active={sortBy === 'nextDueDate'}
                      direction={sortBy === 'nextDueDate' ? sortOrder : 'asc'}
                      onClick={() => onSortChange('nextDueDate')}
                    >
                      Próximo vencimento
                    </TableSortLabel>
                  ) : (
                    'Próximo vencimento'
                  )}
                </TableCell>
                <TableCell>
                  {onSortChange ? (
                    <TableSortLabel
                      active={sortBy === 'status'}
                      direction={sortBy === 'status' ? sortOrder : 'asc'}
                      onClick={() => onSortChange('status')}
                    >
                      Status
                    </TableSortLabel>
                  ) : (
                    'Status'
                  )}
                </TableCell>
                <TableCell align="right">Ações</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading && (
                <TableSkeleton columns={desktopColumnCount} rows={5} />
              )}
              {!isLoading && accounts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={desktopColumnCount}>
                    {renderEmptyState()}
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && accounts.length > 0 && (
                <AnimatePresence mode="popLayout">
                  {groupedEntries.map(entry => {
                    if (entry.kind === 'recurrence') {
                      return (
                        <RecurrenceDesktopGroupRow
                          key={entry.key}
                          mode={mode}
                          recurrence={entry.recurrence}
                          accounts={entry.accounts}
                          representative={entry.representative}
                          nextOpenAccount={entry.nextOpenAccount}
                          paidInView={entry.paidInView}
                          pendingInView={entry.pendingInView}
                          desktopColumnCount={desktopColumnCount}
                          showBatchColumn={showBatchColumn}
                          isExpanded={expandedRows.has(entry.key)}
                          onToggleExpand={() => toggleRow(entry.key)}
                          getCounterpartyName={getCounterpartyName}
                          getAccountSettledAmount={getAccountSettledAmount}
                          canEdit={canEdit}
                          canDelete={canDelete}
                          canRegisterPayment={canRegisterPayment}
                          onPayment={onPayment}
                          onViewPayments={onViewPayments}
                          onEdit={onEdit}
                          onDelete={onDelete}
                          onCancelRecurrence={onCancelRecurrence}
                          onDeleteRecurrence={onDeleteRecurrence}
                          calendarStatus={calendarStatus}
                          onSubscribeRecurrenceCalendar={
                            onSubscribeRecurrenceCalendar
                          }
                          onUnsubscribeRecurrenceCalendar={
                            onUnsubscribeRecurrenceCalendar
                          }
                          onSyncRecurrenceCalendarPending={
                            onSyncRecurrenceCalendarPending
                          }
                          syncingRecurrenceId={syncingRecurrenceId}
                        />
                      );
                    }
                    const account = entry.account;
                    const isExpanded = expandedRows.has(account.id);
                    const installments = account.installments || [];
                    const progress = hasInstallments(account)
                      ? computeInstallmentProgress(installments)
                      : null;
                    const accountSettled = getAccountSettledAmount(account);
                    const counterpartyName = getCounterpartyName(account);
                    const nextOpenInstallment =
                      getNextOpenInstallment(installments);
                    const nextOpenRemaining = nextOpenInstallment
                      ? Math.max(
                          0,
                          Math.round(
                            (nextOpenInstallment.amount -
                              getInstallmentSettledAmount(
                                nextOpenInstallment
                              )) *
                              100
                          ) / 100
                        )
                      : 0;
                    const canBatchSelect = Boolean(
                      nextOpenInstallment && nextOpenRemaining > 0
                    );
                    const isBatchSelected = Boolean(
                      nextOpenInstallment &&
                      selectedBatchIds?.has(nextOpenInstallment.id)
                    );
                    const actionVerb =
                      mode === 'receivable' ? 'Receber' : 'Pagar';
                    const primaryPaymentTooltip = nextOpenInstallment
                      ? installments.length > 1
                        ? `${actionVerb} ${nextOpenInstallment.installmentNumber}ª parcela — vence ${formatLocalDate(nextOpenInstallment.dueDate)}`
                        : `${copy.registerSettlementTooltip} — vence ${formatLocalDate(nextOpenInstallment.dueDate)}`
                      : copy.registerSettlementTooltip;
                    const calendarState = deriveAccountCalendarState(
                      installments,
                      calendarStatus
                    );
                    const calendarMenuAction = getAccountCalendarMenuAction(
                      calendarState,
                      calendarStatus
                    );
                    const hasOverflowItems =
                      canEdit ||
                      (Boolean(onViewPayments) && accountSettled > 0) ||
                      Boolean(calendarMenuAction) ||
                      (canManageInstallments &&
                        Boolean(onAppendInstallments) &&
                        hasOpenInstallment(account)) ||
                      (canCreate && Boolean(onDuplicate)) ||
                      canDelete;

                    return (
                      <React.Fragment key={account.id}>
                        <MotionTableRow
                          hover
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          transition={{ duration: 0.16 }}
                        >
                          {showBatchColumn && (
                            <TableCell padding="checkbox">
                              {canBatchSelect &&
                                nextOpenInstallment &&
                                onToggleBatchSelect && (
                                  <Checkbox
                                    size="small"
                                    checked={isBatchSelected}
                                    onChange={() =>
                                      onToggleBatchSelect({
                                        accountId: account.id,
                                        installmentId: nextOpenInstallment.id,
                                        installmentNumber:
                                          nextOpenInstallment.installmentNumber,
                                        totalInstallments: installments.length,
                                        counterpartyName,
                                        dueDate: nextOpenInstallment.dueDate,
                                        remainingAmount: nextOpenRemaining,
                                      })
                                    }
                                    inputProps={{
                                      'aria-label': `Selecionar ${counterpartyName} para baixa em lote`,
                                    }}
                                  />
                                )}
                            </TableCell>
                          )}
                          <TableCell>
                            {hasInstallments(account) && (
                              <IconButton
                                size="small"
                                onClick={() => toggleRow(account.id)}
                                aria-label={
                                  isExpanded
                                    ? `Recolher parcelas de ${counterpartyName}`
                                    : `Expandir parcelas de ${counterpartyName}`
                                }
                                aria-expanded={isExpanded}
                              >
                                {isExpanded ? (
                                  <ExpandLessIcon />
                                ) : (
                                  <ExpandMoreIcon />
                                )}
                              </IconButton>
                            )}
                          </TableCell>
                          <TableCell>
                            <Box
                              sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 0.5,
                              }}
                            >
                              <Box
                                sx={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 0.75,
                                }}
                              >
                                <Typography fontWeight="600" fontSize="0.9rem">
                                  {getCounterpartyName(account)}
                                </Typography>
                                <AccountAppointmentOriginBadge
                                  appointment={account.appointment}
                                  appointmentSeries={
                                    account.appointmentSeries ??
                                    account.recurrence?.appointmentSeries
                                  }
                                  schedulingEnabled={schedulingEnabled}
                                  onNavigate={navigate}
                                />
                                <AccountCalendarBadge state={calendarState} />
                              </Box>

                              <Box
                                sx={{
                                  display: 'flex',
                                  gap: 0.5,
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                }}
                              >
                                {account.category && (
                                  <Chip
                                    label={account.category.name}
                                    size="small"
                                    sx={{
                                      bgcolor:
                                        account.category.color || '#6B7280',
                                      color: 'white',
                                      fontWeight: 600,
                                      fontSize: '0.7rem',
                                      height: 22,
                                    }}
                                  />
                                )}
                                {account.tags.map(({ tag }) => (
                                  <Chip
                                    key={tag.id}
                                    label={tag.name}
                                    size="small"
                                    variant="outlined"
                                    sx={{
                                      borderColor: tag.color || '#3B82F6',
                                      color: tag.color || '#3B82F6',
                                      fontSize: '0.7rem',
                                      height: 22,
                                      fontWeight: 500,
                                    }}
                                  />
                                ))}
                              </Box>

                              {hasInstallments(account) && progress && (
                                <Box sx={{ mt: 0.5, maxWidth: 300 }}>
                                  <Box
                                    sx={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      mb: 0.5,
                                    }}
                                  >
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      fontWeight={500}
                                      sx={{
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {progress.paidCount}/{progress.totalCount}{' '}
                                      parcelas
                                    </Typography>
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      fontWeight={600}
                                      sx={{
                                        fontVariantNumeric: 'tabular-nums',
                                      }}
                                    >
                                      {progress.percentage}%
                                    </Typography>
                                  </Box>
                                  <LinearProgress
                                    variant="determinate"
                                    value={progress.percentage}
                                    sx={{
                                      height: 6,
                                      borderRadius: 1,
                                      bgcolor: 'grey.200',
                                      '& .MuiLinearProgress-bar': {
                                        borderRadius: 1,
                                      },
                                    }}
                                  />
                                </Box>
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">
                            {account.nextUnpaidAmount !== null &&
                            account.nextUnpaidAmount !== account.amount ? (
                              <Box
                                sx={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'flex-end',
                                }}
                              >
                                <Typography
                                  fontWeight="medium"
                                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                                >
                                  {formatCurrency(account.nextUnpaidAmount)}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  sx={{
                                    color: 'text.secondary',
                                    fontWeight: 500,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  Total: {formatCurrency(account.amount)}
                                </Typography>
                              </Box>
                            ) : (
                              <Typography
                                fontWeight="medium"
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {formatCurrency(account.amount)}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                              }}
                            >
                              {account.nextUnpaidDueDate ? (
                                <>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                                  >
                                    {formatLocalDate(account.nextUnpaidDueDate)}
                                  </Typography>
                                  {account.installments?.some(
                                    inst =>
                                      inst.isOverdue && inst.status !== 'PAID'
                                  ) && (
                                    <Chip
                                      label="Vencido"
                                      size="small"
                                      color="error"
                                      sx={{
                                        height: 20,
                                        fontSize: '0.65rem',
                                        fontWeight: 600,
                                      }}
                                    />
                                  )}
                                </>
                              ) : (
                                '-'
                              )}
                            </Box>
                          </TableCell>
                          <TableCell>
                            <StatusChip status={account.status} type={mode} />
                          </TableCell>
                          <TableCell align="right">
                            <Box
                              sx={{
                                display: 'flex',
                                gap: 0.5,
                                justifyContent: 'flex-end',
                                alignItems: 'center',
                              }}
                            >
                              {canRegisterPayment && nextOpenInstallment && (
                                <Tooltip title={primaryPaymentTooltip}>
                                  <IconButton
                                    size="small"
                                    color="success"
                                    aria-label={`${primaryPaymentTooltip} de ${counterpartyName}`}
                                    onClick={() =>
                                      onPayment(nextOpenInstallment)
                                    }
                                  >
                                    <PaymentIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {hasOverflowItems && (
                                <Tooltip title="Mais ações">
                                  <IconButton
                                    size="small"
                                    aria-label={`Mais ações de ${counterpartyName}`}
                                    aria-haspopup="menu"
                                    aria-expanded={
                                      rowMenuState?.account.id === account.id
                                        ? 'true'
                                        : undefined
                                    }
                                    onClick={event =>
                                      openRowMenu(event, account)
                                    }
                                  >
                                    <MoreVertIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                          </TableCell>
                        </MotionTableRow>

                        {hasInstallments(account) && (
                          <TableRow>
                            <TableCell
                              style={{ paddingBottom: 0, paddingTop: 0 }}
                              colSpan={desktopColumnCount}
                            >
                              <Collapse
                                in={isExpanded}
                                timeout="auto"
                                unmountOnExit
                              >
                                <Box sx={{ margin: 2 }}>
                                  <Typography
                                    variant="subtitle2"
                                    gutterBottom
                                    component="div"
                                  >
                                    Parcelas
                                  </Typography>
                                  {canManageInstallments &&
                                    onAppendInstallments &&
                                    hasOpenInstallment(account) && (
                                      <Button
                                        size="small"
                                        startIcon={<AddIcon />}
                                        onClick={() =>
                                          onAppendInstallments(account)
                                        }
                                        sx={{ mb: 1 }}
                                      >
                                        Adicionar parcelas
                                      </Button>
                                    )}
                                  <Table size="small">
                                    <TableHead>
                                      <TableRow>
                                        <TableCell>Parcela</TableCell>
                                        <TableCell align="right">
                                          Valor
                                        </TableCell>
                                        <TableCell>Vencimento</TableCell>
                                        <TableCell>Status</TableCell>
                                        <TableCell align="right">
                                          {copy.settledColumn}
                                        </TableCell>
                                        <TableCell>Tags</TableCell>
                                        <TableCell>Obs</TableCell>
                                        <TableCell align="right">
                                          Ações
                                        </TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {installments.map(installment => {
                                        const installmentSettled =
                                          getInstallmentSettledAmount(
                                            installment
                                          );
                                        const isFocusedInstallment =
                                          focusedInstallmentId ===
                                          installment.id;
                                        return (
                                          <TableRow
                                            key={installment.id}
                                            data-installment-id={installment.id}
                                            data-focused={
                                              isFocusedInstallment
                                                ? 'true'
                                                : undefined
                                            }
                                            sx={
                                              isFocusedInstallment
                                                ? {
                                                    bgcolor: 'primary.lighter',
                                                    boxShadow: theme =>
                                                      `inset 3px 0 0 ${theme.palette.primary.main}`,
                                                  }
                                                : undefined
                                            }
                                          >
                                            <TableCell>
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: 1,
                                                }}
                                              >
                                                <Typography
                                                  variant="body2"
                                                  fontWeight="bold"
                                                  color={getInstallmentTextColor(
                                                    installment.installmentNumber,
                                                    installments.length
                                                  )}
                                                  sx={{
                                                    fontVariantNumeric:
                                                      'tabular-nums',
                                                  }}
                                                >
                                                  {installments.length === 1
                                                    ? 'Única'
                                                    : `${installment.installmentNumber}/${installments.length}`}
                                                </Typography>
                                                {installments.length > 1 &&
                                                  installment.installmentNumber ===
                                                    1 && (
                                                    <Chip
                                                      label="1ª"
                                                      size="small"
                                                      color="primary"
                                                      variant="outlined"
                                                      sx={{
                                                        fontSize: '0.65rem',
                                                        height: '16px',
                                                        minWidth: '24px',
                                                      }}
                                                    />
                                                  )}
                                                {installments.length > 1 &&
                                                  installment.installmentNumber ===
                                                    installments.length && (
                                                    <Chip
                                                      label="Última"
                                                      size="small"
                                                      color="success"
                                                      variant="outlined"
                                                      sx={{
                                                        fontSize: '0.65rem',
                                                        height: '16px',
                                                      }}
                                                    />
                                                  )}
                                                {(installment.lineItemsCount ??
                                                  0) > 0 && (
                                                  <Chip
                                                    component="button"
                                                    type="button"
                                                    clickable
                                                    aria-label={`Ver ${installment.lineItemsCount} ${installment.lineItemsCount === 1 ? 'item detalhado' : 'itens detalhados'} da parcela ${installment.installmentNumber}`}
                                                    onClick={event =>
                                                      openDetailPopover(
                                                        event,
                                                        `${installment.lineItemsCount} ${installment.lineItemsCount === 1 ? 'item detalhado' : 'itens detalhados'}`,
                                                        <Box>
                                                          {(
                                                            installment.lineItems ??
                                                            []
                                                          )
                                                            .slice(0, 8)
                                                            .map(li => (
                                                              <Typography
                                                                key={li.id}
                                                                variant="caption"
                                                                display="block"
                                                                sx={{
                                                                  fontVariantNumeric:
                                                                    'tabular-nums',
                                                                }}
                                                              >
                                                                •{' '}
                                                                {li.description}{' '}
                                                                —{' '}
                                                                {formatCurrency(
                                                                  li.amount
                                                                )}
                                                              </Typography>
                                                            ))}
                                                          {(installment.lineItemsCount ??
                                                            0) > 8 && (
                                                            <Typography
                                                              variant="caption"
                                                              color="text.secondary"
                                                              display="block"
                                                              sx={{ mt: 0.5 }}
                                                            >
                                                              ...e mais{' '}
                                                              {(installment.lineItemsCount ??
                                                                0) - 8}
                                                            </Typography>
                                                          )}
                                                        </Box>
                                                      )
                                                    }
                                                    icon={
                                                      <ListAltIcon
                                                        sx={{
                                                          fontSize:
                                                            '0.75rem !important',
                                                        }}
                                                      />
                                                    }
                                                    label={
                                                      installment.lineItemsCount
                                                    }
                                                    size="small"
                                                    color="secondary"
                                                    variant="outlined"
                                                    sx={{
                                                      fontSize: '0.65rem',
                                                      height: 18,
                                                      '& .MuiChip-icon': {
                                                        ml: '4px',
                                                      },
                                                    }}
                                                  />
                                                )}
                                              </Box>
                                            </TableCell>
                                            <TableCell align="right">
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  justifyContent: 'flex-end',
                                                  gap: 0.5,
                                                }}
                                              >
                                                {activeInlineEdit?.installmentId ===
                                                  installment.id &&
                                                activeInlineEdit.field ===
                                                  'amount' ? (
                                                  <Box
                                                    sx={{
                                                      display: 'flex',
                                                      flexDirection: 'column',
                                                      alignItems: 'flex-end',
                                                      gap: 0.25,
                                                    }}
                                                    onKeyDown={event => {
                                                      if (
                                                        event.key === 'Enter'
                                                      ) {
                                                        event.preventDefault();
                                                        void handleSaveEdit(
                                                          account,
                                                          installment
                                                        );
                                                      } else if (
                                                        event.key === 'Escape'
                                                      ) {
                                                        event.preventDefault();
                                                        handleCancelEdit();
                                                      }
                                                    }}
                                                  >
                                                    <Box
                                                      sx={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 0.5,
                                                      }}
                                                    >
                                                      <CurrencyField
                                                        size="small"
                                                        value={editAmount}
                                                        onChange={value => {
                                                          setEditAmount(value);
                                                          if (inlineEditError) {
                                                            setInlineEditError(
                                                              null
                                                            );
                                                          }
                                                        }}
                                                        disabled={
                                                          isSavingInline
                                                        }
                                                        error={Boolean(
                                                          inlineEditError
                                                        )}
                                                        sx={{
                                                          width: '140px',
                                                          '& input': {
                                                            textAlign: 'right',
                                                            fontSize:
                                                              '0.875rem',
                                                            padding: '4px 8px',
                                                            fontVariantNumeric:
                                                              'tabular-nums',
                                                          },
                                                        }}
                                                        autoFocus
                                                      />
                                                      <InlineEditActionButtons
                                                        saveAriaLabel={`Salvar valor da parcela ${installment.installmentNumber}`}
                                                        cancelAriaLabel={`Cancelar edição do valor da parcela ${installment.installmentNumber}`}
                                                        isSaving={
                                                          isSavingInline
                                                        }
                                                        onSave={() =>
                                                          void handleSaveEdit(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                        onCancel={
                                                          handleCancelEdit
                                                        }
                                                      />
                                                    </Box>
                                                    {inlineEditError && (
                                                      <Typography
                                                        variant="caption"
                                                        color="error"
                                                        role="alert"
                                                      >
                                                        {inlineEditError}
                                                      </Typography>
                                                    )}
                                                  </Box>
                                                ) : (
                                                  <>
                                                    <Typography
                                                      variant="body2"
                                                      sx={{
                                                        fontVariantNumeric:
                                                          'tabular-nums',
                                                      }}
                                                    >
                                                      {formatCurrency(
                                                        installment.amount
                                                      )}
                                                    </Typography>
                                                    {canManageInstallments &&
                                                      onUpdateInstallment &&
                                                      installment.status ===
                                                        'PENDING' && (
                                                        <Tooltip title="Editar valor">
                                                          <IconButton
                                                            size="small"
                                                            aria-label={`Editar valor da parcela ${installment.installmentNumber}`}
                                                            onClick={() =>
                                                              handleStartEdit(
                                                                installment
                                                              )
                                                            }
                                                            sx={{
                                                              ml: 0.5,
                                                              padding: 0.5,
                                                            }}
                                                          >
                                                            <EditIcon
                                                              sx={{
                                                                fontSize: 16,
                                                              }}
                                                            />
                                                          </IconButton>
                                                        </Tooltip>
                                                      )}
                                                  </>
                                                )}
                                              </Box>
                                            </TableCell>
                                            <TableCell>
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: 1,
                                                }}
                                              >
                                                {activeInlineEdit?.installmentId ===
                                                  installment.id &&
                                                activeInlineEdit.field ===
                                                  'dueDate' ? (
                                                  <Box
                                                    sx={{
                                                      display: 'flex',
                                                      flexDirection: 'column',
                                                      alignItems: 'flex-start',
                                                      gap: 0.25,
                                                    }}
                                                    onKeyDown={event => {
                                                      if (
                                                        event.key === 'Enter'
                                                      ) {
                                                        event.preventDefault();
                                                        void handleSaveEditDueDate(
                                                          account,
                                                          installment
                                                        );
                                                      } else if (
                                                        event.key === 'Escape'
                                                      ) {
                                                        event.preventDefault();
                                                        handleCancelEdit();
                                                      }
                                                    }}
                                                  >
                                                    <Box
                                                      sx={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 0.5,
                                                      }}
                                                    >
                                                      <TextField
                                                        type="date"
                                                        size="small"
                                                        value={editDueDate}
                                                        disabled={
                                                          isSavingInline
                                                        }
                                                        error={Boolean(
                                                          inlineEditError
                                                        )}
                                                        onChange={e => {
                                                          setEditDueDate(
                                                            e.target.value
                                                          );
                                                          if (inlineEditError) {
                                                            setInlineEditError(
                                                              null
                                                            );
                                                          }
                                                        }}
                                                        sx={{
                                                          width: '140px',
                                                          '& input': {
                                                            fontSize:
                                                              '0.875rem',
                                                            padding: '4px 8px',
                                                            fontVariantNumeric:
                                                              'tabular-nums',
                                                          },
                                                        }}
                                                        autoFocus
                                                        InputLabelProps={{
                                                          shrink: true,
                                                        }}
                                                      />
                                                      <InlineEditActionButtons
                                                        saveAriaLabel={`Salvar vencimento da parcela ${installment.installmentNumber}`}
                                                        cancelAriaLabel={`Cancelar edição do vencimento da parcela ${installment.installmentNumber}`}
                                                        isSaving={
                                                          isSavingInline
                                                        }
                                                        onSave={() =>
                                                          void handleSaveEditDueDate(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                        onCancel={
                                                          handleCancelEdit
                                                        }
                                                      />
                                                    </Box>
                                                    {inlineEditError && (
                                                      <Typography
                                                        variant="caption"
                                                        color="error"
                                                        role="alert"
                                                      >
                                                        {inlineEditError}
                                                      </Typography>
                                                    )}
                                                  </Box>
                                                ) : (
                                                  <>
                                                    <Typography
                                                      variant="body2"
                                                      sx={{
                                                        fontVariantNumeric:
                                                          'tabular-nums',
                                                      }}
                                                    >
                                                      {formatLocalDate(
                                                        installment.dueDate
                                                      )}
                                                    </Typography>
                                                    {installment.isOverdue &&
                                                      installment.status !==
                                                        'PAID' && (
                                                        <Chip
                                                          label="Vencido"
                                                          size="small"
                                                          color="error"
                                                          sx={{
                                                            height: 18,
                                                            fontSize: '0.65rem',
                                                            fontWeight: 600,
                                                          }}
                                                        />
                                                      )}
                                                    {canManageInstallments &&
                                                      onUpdateInstallmentDueDate &&
                                                      installment.status ===
                                                        'PENDING' && (
                                                        <Tooltip title="Editar data">
                                                          <IconButton
                                                            size="small"
                                                            aria-label={`Editar data de vencimento da parcela ${installment.installmentNumber}`}
                                                            onClick={() =>
                                                              handleStartEditDueDate(
                                                                installment
                                                              )
                                                            }
                                                            sx={{
                                                              ml: 0.5,
                                                              padding: 0.5,
                                                            }}
                                                          >
                                                            <EditIcon
                                                              sx={{
                                                                fontSize: 16,
                                                              }}
                                                            />
                                                          </IconButton>
                                                        </Tooltip>
                                                      )}
                                                  </>
                                                )}
                                              </Box>
                                            </TableCell>
                                            <TableCell>
                                              <Box
                                                sx={{
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: 0.75,
                                                }}
                                              >
                                                <StatusChip
                                                  status={installment.status}
                                                  type={mode}
                                                />
                                                <InstallmentCalendarBadge
                                                  reminder={
                                                    installment.calendarReminder
                                                  }
                                                />
                                              </Box>
                                            </TableCell>
                                            <TableCell align="right">
                                              {installmentSettled > 0 ? (
                                                <Typography
                                                  variant="body2"
                                                  color="success.main"
                                                  fontWeight="medium"
                                                  sx={{
                                                    fontVariantNumeric:
                                                      'tabular-nums',
                                                  }}
                                                >
                                                  {formatCurrency(
                                                    installmentSettled
                                                  )}
                                                </Typography>
                                              ) : (
                                                <Typography
                                                  variant="body2"
                                                  color="text.secondary"
                                                >
                                                  —
                                                </Typography>
                                              )}
                                            </TableCell>
                                            <TableCell>
                                              {installment.tags &&
                                              installment.tags.length > 0 ? (
                                                <Chip
                                                  component="button"
                                                  type="button"
                                                  clickable
                                                  aria-label={`Ver ${installment.tags.length} tags da parcela ${installment.installmentNumber}`}
                                                  onClick={event =>
                                                    openDetailPopover(
                                                      event,
                                                      `Tags da parcela ${installment.installmentNumber}`,
                                                      <Box
                                                        sx={{
                                                          display: 'flex',
                                                          flexWrap: 'wrap',
                                                          gap: 0.5,
                                                        }}
                                                      >
                                                        {installment.tags
                                                          ?.slice(0, 12)
                                                          .map(t => (
                                                            <Chip
                                                              key={t.tag.id}
                                                              label={t.tag.name}
                                                              size="small"
                                                              sx={{
                                                                bgcolor:
                                                                  t.tag.color ||
                                                                  '#e0e0e0',
                                                                color: '#fff',
                                                              }}
                                                            />
                                                          ))}
                                                        {(installment.tags
                                                          ?.length ?? 0) >
                                                          12 && (
                                                          <Typography
                                                            variant="caption"
                                                            color="text.secondary"
                                                            sx={{
                                                              width: '100%',
                                                              mt: 0.5,
                                                            }}
                                                          >
                                                            ...e mais{' '}
                                                            {(installment.tags
                                                              ?.length ?? 0) -
                                                              12}{' '}
                                                            tags
                                                          </Typography>
                                                        )}
                                                      </Box>
                                                    )
                                                  }
                                                  icon={<LocalOfferIcon />}
                                                  label={`+${installment.tags.length}`}
                                                  size="small"
                                                  color="primary"
                                                  variant="outlined"
                                                />
                                              ) : (
                                                <Typography
                                                  variant="body2"
                                                  color="text.secondary"
                                                >
                                                  —
                                                </Typography>
                                              )}
                                            </TableCell>
                                            <TableCell>
                                              {installment.notes ? (
                                                <IconButton
                                                  size="small"
                                                  aria-label={`Ver observações da parcela ${installment.installmentNumber}`}
                                                  onClick={event =>
                                                    openDetailPopover(
                                                      event,
                                                      `Observações da parcela ${installment.installmentNumber}`,
                                                      <Typography
                                                        variant="body2"
                                                        sx={{
                                                          whiteSpace:
                                                            'pre-wrap',
                                                        }}
                                                      >
                                                        {installment.notes}
                                                      </Typography>
                                                    )
                                                  }
                                                >
                                                  <CommentIcon
                                                    fontSize="small"
                                                    color="action"
                                                  />
                                                </IconButton>
                                              ) : (
                                                <Typography
                                                  variant="body2"
                                                  color="text.secondary"
                                                >
                                                  —
                                                </Typography>
                                              )}
                                            </TableCell>
                                            <TableCell align="right">
                                              <Box
                                                sx={{
                                                  display: 'flex',
                                                  gap: 0.5,
                                                  justifyContent: 'flex-end',
                                                }}
                                              >
                                                {onViewPayments &&
                                                  installmentSettled > 0 && (
                                                    <Tooltip
                                                      title={
                                                        copy.viewSettlementsTooltip
                                                      }
                                                    >
                                                      <IconButton
                                                        size="small"
                                                        color="info"
                                                        aria-label={`${copy.viewSettlementsTooltip} da parcela ${installment.installmentNumber}`}
                                                        onClick={() =>
                                                          onViewPayments(
                                                            account
                                                          )
                                                        }
                                                      >
                                                        <HistoryIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  )}
                                                {canManageInstallments &&
                                                  onEditInstallment && (
                                                    <Tooltip title="Editar parcela completa">
                                                      <IconButton
                                                        size="small"
                                                        aria-label={`Editar parcela ${installment.installmentNumber} completa`}
                                                        onClick={() =>
                                                          onEditInstallment(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                      >
                                                        <EditNoteIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  )}
                                                {canRegisterPayment && (
                                                  <Tooltip
                                                    title={
                                                      copy.registerSettlementTooltip
                                                    }
                                                  >
                                                    <span>
                                                      <IconButton
                                                        size="small"
                                                        color="success"
                                                        aria-label={`${copy.registerSettlementTooltip} da parcela ${installment.installmentNumber}`}
                                                        onClick={() =>
                                                          onPayment(installment)
                                                        }
                                                        disabled={
                                                          installment.status ===
                                                          'PAID'
                                                        }
                                                      >
                                                        <PaymentIcon fontSize="small" />
                                                      </IconButton>
                                                    </span>
                                                  </Tooltip>
                                                )}
                                                {canManageInstallments &&
                                                  onDeleteInstallment &&
                                                  installment.status ===
                                                    'PENDING' &&
                                                  installments.length > 1 && (
                                                    <Tooltip title="Excluir parcela">
                                                      <IconButton
                                                        size="small"
                                                        color="error"
                                                        aria-label={`Excluir parcela ${installment.installmentNumber}`}
                                                        onClick={() =>
                                                          onDeleteInstallment(
                                                            account,
                                                            installment
                                                          )
                                                        }
                                                      >
                                                        <DeleteIcon fontSize="small" />
                                                      </IconButton>
                                                    </Tooltip>
                                                  )}
                                              </Box>
                                            </TableCell>
                                          </TableRow>
                                        );
                                      })}
                                    </TableBody>
                                  </Table>
                                </Box>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
                </AnimatePresence>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Box
        ref={sentinelRef}
        sx={{ py: 2, display: 'flex', justifyContent: 'center' }}
      >
        {isFetchingNextPage && <CircularProgress size={28} />}
        {!isLoading && !hasNextPage && accounts.length > 0 && (
          <Typography variant="caption" color="text.secondary">
            Todos os registros foram carregados
          </Typography>
        )}
      </Box>
      <Menu
        anchorEl={rowMenuState?.anchorEl}
        open={Boolean(rowMenuState)}
        onClose={closeRowMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {rowMenuState &&
          (() => {
            const state = deriveAccountCalendarState(
              rowMenuState.account.installments || [],
              calendarStatus
            );
            const menuAction = getAccountCalendarMenuAction(
              state,
              calendarStatus
            );
            const secondaryRemoveAction =
              menuAction?.action !== 'remove'
                ? getAccountCalendarRemoveAction(state, calendarStatus)
                : null;
            if (!menuAction && !secondaryRemoveAction) return null;
            const useBusyIcon =
              menuAction?.action === 'reconnect' ||
              menuAction?.action === 'remove' ||
              menuAction?.disabled;
            return (
              <>
                {menuAction && (
                  <MenuItem
                    disabled={menuAction.disabled}
                    sx={{
                      alignItems: menuAction.helperText
                        ? 'flex-start'
                        : 'center',
                      py: menuAction.helperText ? 1 : undefined,
                      maxWidth: 320,
                      '&.Mui-disabled': {
                        opacity: 0.72,
                      },
                    }}
                    onClick={() => {
                      if (menuAction.disabled) return;
                      const target = rowMenuState.account;
                      closeRowMenu();
                      if (menuAction.action === 'schedule') {
                        onAddCalendarReminder?.(target);
                      } else if (menuAction.action === 'remove') {
                        onRemoveCalendarReminder?.(
                          target,
                          state.removableCount
                        );
                      } else if (
                        menuAction.action === 'connect' ||
                        menuAction.action === 'reconnect'
                      ) {
                        navigate('/integrations');
                      }
                    }}
                  >
                    <ListItemIcon sx={{ mt: menuAction.helperText ? 0.25 : 0 }}>
                      {useBusyIcon ? (
                        <EventBusyIcon
                          fontSize="small"
                          color={
                            menuAction.color === 'warning' ? 'warning' : 'action'
                          }
                        />
                      ) : (
                        <EventAvailableIcon
                          fontSize="small"
                          color={menuAction.color}
                        />
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={menuAction.label}
                      secondary={menuAction.helperText}
                      secondaryTypographyProps={{
                        variant: 'caption',
                        sx: { whiteSpace: 'normal', lineHeight: 1.35 },
                      }}
                    />
                  </MenuItem>
                )}
                {secondaryRemoveAction && onRemoveCalendarReminder && (
                  <MenuItem
                    sx={{
                      alignItems: secondaryRemoveAction.helperText
                        ? 'flex-start'
                        : 'center',
                      py: secondaryRemoveAction.helperText ? 1 : undefined,
                      maxWidth: 320,
                    }}
                    onClick={() => {
                      const target = rowMenuState.account;
                      closeRowMenu();
                      onRemoveCalendarReminder(target, state.removableCount);
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        mt: secondaryRemoveAction.helperText ? 0.25 : 0,
                      }}
                    >
                      <EventBusyIcon fontSize="small" color="warning" />
                    </ListItemIcon>
                    <ListItemText
                      primary={secondaryRemoveAction.label}
                      secondary={secondaryRemoveAction.helperText}
                      secondaryTypographyProps={{
                        variant: 'caption',
                        sx: { whiteSpace: 'normal', lineHeight: 1.35 },
                      }}
                    />
                  </MenuItem>
                )}
              </>
            );
          })()}
        {rowMenuState && canEdit && (
          <MenuItem
            onClick={() => {
              const target = rowMenuState.account;
              closeRowMenu();
              onEdit(target);
            }}
          >
            <ListItemIcon>
              <EditIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Editar</ListItemText>
          </MenuItem>
        )}
        {rowMenuState &&
          onViewPayments &&
          getAccountSettledAmount(rowMenuState.account) > 0 && (
            <MenuItem
              onClick={() => {
                const target = rowMenuState.account;
                closeRowMenu();
                onViewPayments(target);
              }}
            >
              <ListItemIcon>
                <HistoryIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>{copy.viewSettlementsTooltip}</ListItemText>
            </MenuItem>
          )}
        {rowMenuState &&
          canManageInstallments &&
          onAppendInstallments &&
          hasOpenInstallment(rowMenuState.account) && (
            <MenuItem
              onClick={() => {
                const target = rowMenuState.account;
                closeRowMenu();
                onAppendInstallments(target);
              }}
            >
              <ListItemIcon>
                <AddIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Adicionar parcelas</ListItemText>
            </MenuItem>
          )}
        {rowMenuState && canCreate && onDuplicate && (
          <MenuItem
            onClick={() => {
              const target = rowMenuState.account;
              closeRowMenu();
              onDuplicate(target);
            }}
          >
            <ListItemIcon>
              <ContentCopyIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Duplicar</ListItemText>
          </MenuItem>
        )}
        {rowMenuState && canDelete && <Divider />}
        {rowMenuState && canDelete && (
          <MenuItem
            sx={{ color: 'error.main' }}
            onClick={() => {
              const target = rowMenuState.account;
              closeRowMenu();
              onDelete(target);
            }}
          >
            <ListItemIcon sx={{ color: 'inherit' }}>
              <DeleteIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Excluir</ListItemText>
          </MenuItem>
        )}
      </Menu>

      <Popover
        open={Boolean(detailPopover)}
        anchorEl={detailPopover?.anchorEl}
        onClose={closeDetailPopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        PaperProps={{ sx: { p: 2, maxWidth: 320 } }}
      >
        {detailPopover && (
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
              {detailPopover.title}
            </Typography>
            {detailPopover.content}
          </Box>
        )}
      </Popover>
    </Box>
  );
}
