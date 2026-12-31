import { useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Box,
  Button,
  CircularProgress,
  Drawer,
  IconButton,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import NotificationsIcon from '@mui/icons-material/Notifications';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import SettingsIcon from '@mui/icons-material/Settings';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import { useNavigate } from 'react-router-dom';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { QuickPaymentDialog } from '@/features/payments/components/QuickPaymentDialog';
import { usePaymentOperations } from '@/features/payments/hooks/usePayments';
import type { PaymentFormData } from '@/features/payments/types';
import type { PayableInstallment } from '@/features/payables/types';
import type { ReceivableInstallment } from '@/features/receivables/types';
import {
  useGoogleCalendarIntegration,
  useRetryCalendarReminder,
  useScheduleAccountCalendarReminders,
} from '@/features/integrations/hooks/useGoogleCalendarIntegration';
import { CalendarColorDot } from '@/features/integrations/components/CalendarColorDot';
import { formatReminderOffset } from '@/features/integrations/components/ReminderOffsetsSelector';
import { useDueAlerts } from '../hooks/useDueAlerts';
import type { DueAlertItem } from '../types';
import {
  buildAccountNavigationUrl,
  computeAlertSummary,
  computeCalendarAlertSummary,
  deduplicateEligibleAccountsForCalendarSync,
  filterDueAlerts,
  getBadgeUrgencyColor,
  groupDueAlerts,
  sumPendingAmount,
  type AlertCalendarFilter,
  type AlertTypeFilter,
  type CalendarSyncAccountItem,
} from '../utils/alertPresentation';
import { NotificationAlertCard } from './NotificationAlertCard';
import { NotificationCalendarSyncDialog } from './NotificationCalendarSyncDialog';

type OverpaymentIssue = {
  installmentId: string;
  installmentNumber: number;
  accountType: 'PAYABLE' | 'RECEIVABLE';
  currentAmount: number;
  currentPaidOrReceivedAmount: number;
  remainingAmount: number;
  allocationAmount: number;
  extraAmount: number;
};

interface AlertSectionProps {
  title: string;
  items: DueAlertItem[];
  color: 'error.main' | 'warning.dark' | 'text.secondary';
  canRegisterPayment: boolean;
  isMobile: boolean;
  calendarActive: boolean;
  calendarName?: string | null;
  calendarColor?: string | null;
  syncingAccountKey: string | null;
  retryingReminderId: string | null;
  onRegisterPayment: (alert: DueAlertItem) => void;
  onViewAccount: (alert: DueAlertItem) => void;
  onSyncToCalendar: (alert: DueAlertItem) => void;
  onRetryCalendarReminder: (reminderId: string) => void;
}

function AlertSection({
  title,
  items,
  color,
  canRegisterPayment,
  isMobile,
  calendarActive,
  calendarName,
  calendarColor,
  syncingAccountKey,
  retryingReminderId,
  onRegisterPayment,
  onViewAccount,
  onSyncToCalendar,
  onRetryCalendarReminder,
}: AlertSectionProps) {
  if (items.length === 0) return null;

  const subtotal = sumPendingAmount(items);

  return (
    <Box component="section" sx={{ mb: 2.5 }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        sx={{ mb: 1, px: 0.25 }}
      >
        <Typography
          variant="subtitle2"
          fontWeight={700}
          sx={{ color, letterSpacing: '0.01em' }}
        >
          {title} ({items.length})
        </Typography>
        <Typography
          variant="caption"
          fontWeight={600}
          sx={{
            color,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatCurrency(subtotal)}
        </Typography>
      </Stack>
      <Stack spacing={1.25}>
        {items.map(alert => (
          <NotificationAlertCard
            key={alert.notificationId}
            alert={alert}
            canRegisterPayment={canRegisterPayment}
            isMobile={isMobile}
            calendarActive={calendarActive}
            calendarName={calendarName}
            calendarColor={calendarColor}
            calendarSyncing={
              syncingAccountKey === `${alert.accountType}:${alert.accountId}`
            }
            retryingReminderId={retryingReminderId}
            onRegisterPayment={onRegisterPayment}
            onViewAccount={onViewAccount}
            onSyncToCalendar={onSyncToCalendar}
            onRetryCalendarReminder={onRetryCalendarReminder}
          />
        ))}
      </Stack>
    </Box>
  );
}

function LoadingSkeletons() {
  return (
    <Stack spacing={1.5} aria-label="Carregando notificações">
      {[0, 1, 2].map(index => (
        <Box
          key={index}
          sx={{
            border: 1,
            borderColor: 'divider',
            borderRadius: 2,
            p: 1.5,
          }}
        >
          <Stack spacing={1}>
            <Stack direction="row" justifyContent="space-between">
              <Skeleton variant="text" width="55%" height={22} />
              <Skeleton variant="text" width="24%" height={22} />
            </Stack>
            <Skeleton variant="text" width="68%" height={16} />
            <Skeleton variant="text" width="45%" height={16} />
            <Stack direction="row" spacing={1} sx={{ pt: 0.5 }}>
              <Skeleton variant="rounded" width={88} height={32} />
              <Skeleton variant="rounded" width={96} height={32} />
            </Stack>
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

export function NotificationCenter() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();

  const role = useAuthStore(state => state.user?.currentOrganization?.role);
  const canRegisterPayment = role !== 'VIEWER';
  const canOpenSettings = role === 'OWNER' || role === 'ADMIN';
  const { showNotification } = useUIStore();

  const {
    data: alerts = [],
    total,
    settings,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useDueAlerts(100);

  const [open, setOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<AlertTypeFilter>('ALL');
  const [calendarFilter, setCalendarFilter] =
    useState<AlertCalendarFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncingAccountKey, setSyncingAccountKey] = useState<string | null>(
    null
  );
  const [retryingReminderId, setRetryingReminderId] = useState<string | null>(
    null
  );
  const [calendarSyncDialogState, setCalendarSyncDialogState] = useState<{
    open: boolean;
    accounts: CalendarSyncAccountItem[];
    ignoredSyncedCount: number;
    ignoredOverdueCount: number;
  }>({
    open: false,
    accounts: [],
    ignoredSyncedCount: 0,
    ignoredOverdueCount: 0,
  });

  const { data: calendarStatus } = useGoogleCalendarIntegration(open);
  const scheduleSingleMutation = useScheduleAccountCalendarReminders();
  const retryReminderMutation = useRetryCalendarReminder();

  const isCalendarActive = Boolean(
    calendarStatus?.configured && calendarStatus.status === 'ACTIVE'
  );
  const isCalendarReauth = Boolean(
    calendarStatus?.configured && calendarStatus.status === 'REAUTH_REQUIRED'
  );
  const calendarName = calendarStatus?.calendarName || 'PayTrack — Vencimentos';
  const [selectedNotificationId, setSelectedNotificationId] = useState<
    string | null
  >(null);
  const [selectedAlertFallback, setSelectedAlertFallback] =
    useState<DueAlertItem | null>(null);
  const [quickPaymentDialogOpen, setQuickPaymentDialogOpen] = useState(false);
  const [overpaymentConfirmOpen, setOverpaymentConfirmOpen] = useState(false);
  const [pendingPaymentData, setPendingPaymentData] =
    useState<PaymentFormData | null>(null);
  const [overpaymentIssues, setOverpaymentIssues] = useState<
    OverpaymentIssue[]
  >([]);

  const { createMutation } = usePaymentOperations({
    onCreateSuccess: () => {
      setQuickPaymentDialogOpen(false);
      setOverpaymentConfirmOpen(false);
      setPendingPaymentData(null);
      setOverpaymentIssues([]);
      setSelectedNotificationId(null);
      setSelectedAlertFallback(null);
    },
  });

  const selectedAlert = useMemo(() => {
    if (!selectedNotificationId) return null;

    return (
      alerts.find(item => item.notificationId === selectedNotificationId) ??
      selectedAlertFallback
    );
  }, [alerts, selectedNotificationId, selectedAlertFallback]);

  const summary = useMemo(() => computeAlertSummary(alerts), [alerts]);
  const badgeColor = useMemo(() => getBadgeUrgencyColor(alerts), [alerts]);
  const badgeCount = total > 0 ? total : alerts.length;

  const scopedAlerts = useMemo(
    () => filterDueAlerts(alerts, typeFilter, searchQuery, 'ALL'),
    [alerts, typeFilter, searchQuery]
  );

  const calendarSummary = useMemo(
    () => computeCalendarAlertSummary(scopedAlerts),
    [scopedAlerts]
  );

  const eligibleBatchAccounts = useMemo(
    () => deduplicateEligibleAccountsForCalendarSync(scopedAlerts),
    [scopedAlerts]
  );

  const effectiveCalendarFilter: AlertCalendarFilter = isCalendarActive
    ? calendarFilter
    : 'ALL';

  const filteredAlerts = useMemo(
    () =>
      filterDueAlerts(alerts, typeFilter, searchQuery, effectiveCalendarFilter),
    [alerts, typeFilter, searchQuery, effectiveCalendarFilter]
  );

  const groupedAlerts = useMemo(
    () => groupDueAlerts(filteredAlerts),
    [filteredAlerts]
  );

  const hasActiveFilters =
    typeFilter !== 'ALL' ||
    effectiveCalendarFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  const handleOpen = () => {
    setOpen(true);
    void refetch();
  };

  const handleClose = () => {
    setOpen(false);
  };

  const handleClearFilters = () => {
    setTypeFilter('ALL');
    setCalendarFilter('ALL');
    setSearchQuery('');
  };

  const handleOpenBatchCalendarSync = () => {
    if (!isCalendarActive || eligibleBatchAccounts.length === 0) return;

    setCalendarSyncDialogState({
      open: true,
      accounts: eligibleBatchAccounts,
      ignoredSyncedCount: calendarSummary.syncedCount,
      ignoredOverdueCount: calendarSummary.overdueCount,
    });
  };

  const handleSyncSingleAlertToCalendar = async (alert: DueAlertItem) => {
    if (!calendarStatus || !isCalendarActive) return;

    const eligibleCount = alert.accountEligibleFutureInstallmentsCount ?? 1;
    const accountKey = `${alert.accountType}:${alert.accountId}`;

    if (eligibleCount > 1) {
      setCalendarSyncDialogState({
        open: true,
        accounts: [
          {
            key: accountKey,
            accountType: alert.accountType,
            accountId: alert.accountId,
            counterpartyName: alert.counterpartyName,
            nextDueDate: alert.dueDate,
            nextDaysUntilDue: alert.daysUntilDue,
            pendingAmount: alert.pendingAmount,
            installmentNumber: alert.installmentNumber,
            totalInstallments: alert.totalInstallments,
            eligibleFutureInstallmentsCount: eligibleCount,
            alertCountInWindow: 1,
          },
        ],
        ignoredSyncedCount: 0,
        ignoredOverdueCount: 0,
      });
      return;
    }

    setSyncingAccountKey(accountKey);
    try {
      const result = await scheduleSingleMutation.mutateAsync({
        accountType: alert.accountType === 'PAYABLE' ? 'payable' : 'receivable',
        accountId: alert.accountId,
        payload: {
          reminderHour: calendarStatus.defaultReminderHour || '09:00',
          offsetsMinutes: calendarStatus.defaultOffsetsMinutes?.length
            ? calendarStatus.defaultOffsetsMinutes
            : [1440],
          method: calendarStatus.defaultMethod || 'POPUP',
        },
      });

      if (result.reauthRequired) {
        showNotification(
          'Sua conexão com o Google Calendar expirou. Reconecte para continuar.',
          'warning'
        );
      } else if (result.failed > 0 && result.synced === 0) {
        showNotification(
          'Não foi possível adicionar este lembrete ao Google Calendar.',
          'error'
        );
      } else if (result.synced > 0) {
        const offsetsLabel = (
          calendarStatus.defaultOffsetsMinutes?.length
            ? calendarStatus.defaultOffsetsMinutes
            : [1440]
        )
          .map(formatReminderOffset)
          .join(', ');
        showNotification(
          `Adicionado à agenda ${calendarName} (${offsetsLabel} às ${calendarStatus.defaultReminderHour || '09:00'}).`,
          'success'
        );
      } else {
        showNotification(
          'Nenhuma parcela futura elegível para sincronizar.',
          'info'
        );
      }
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } })
        ?.response?.data?.message;
      showNotification(
        message ||
          'Não foi possível adicionar este lembrete ao Google Calendar.',
        'error'
      );
    } finally {
      setSyncingAccountKey(null);
    }
  };

  const handleRetryCalendarReminder = (reminderId: string) => {
    setRetryingReminderId(reminderId);
    retryReminderMutation.mutate(reminderId, {
      onSettled: () => setRetryingReminderId(null),
    });
  };

  const handleOpenSettings = () => {
    handleClose();
    navigate('/organization-settings');
  };

  const handleOpenQuickPayment = (alert: DueAlertItem) => {
    setSelectedNotificationId(alert.notificationId);
    setSelectedAlertFallback(alert);
    setQuickPaymentDialogOpen(true);
  };

  const handleQuickPaymentSubmit = (data: PaymentFormData) => {
    createMutation.mutate(data, {
      onError: error => {
        const code = (error as { response?: { data?: { code?: string } } })
          ?.response?.data?.code;

        if (code === 'OVERPAYMENT_CONFIRMATION_REQUIRED') {
          const issues = (
            error as {
              response?: {
                data?: { overpayments?: OverpaymentIssue[] };
              };
            }
          )?.response?.data?.overpayments;

          setPendingPaymentData(data);
          setOverpaymentIssues(issues ?? []);
          setOverpaymentConfirmOpen(true);
        }
      },
    });
  };

  const handleConfirmOverpayment = () => {
    if (!pendingPaymentData) return;

    createMutation.mutate({
      ...pendingPaymentData,
      confirmOverpayment: true,
    });
  };

  const handleCancelOverpayment = () => {
    setOverpaymentConfirmOpen(false);
    setPendingPaymentData(null);
    setOverpaymentIssues([]);
  };

  const handleViewAccount = (alert: DueAlertItem) => {
    handleClose();
    navigate(buildAccountNavigationUrl(alert));
  };

  const selectedInstallment = useMemo(() => {
    if (!selectedAlert) return null;

    if (selectedAlert.accountType === 'PAYABLE') {
      const payableInstallment: PayableInstallment = {
        id: selectedAlert.installmentId,
        installmentNumber: selectedAlert.installmentNumber,
        totalInstallments: selectedAlert.totalInstallments,
        amount: selectedAlert.amount,
        paidAmount: selectedAlert.paidAmount || 0,
        dueDate: selectedAlert.dueDate,
        status: selectedAlert.status,
        payable: {
          id: selectedAlert.accountId,
          vendor: {
            id: selectedAlert.counterpartyId,
            name: selectedAlert.counterpartyName,
          },
        },
      };

      return payableInstallment;
    }

    const receivableInstallment: ReceivableInstallment = {
      id: selectedAlert.installmentId,
      installmentNumber: selectedAlert.installmentNumber,
      totalInstallments: selectedAlert.totalInstallments,
      amount: selectedAlert.amount,
      receivedAmount: selectedAlert.receivedAmount || 0,
      dueDate: selectedAlert.dueDate,
      status: selectedAlert.status,
      receivable: {
        id: selectedAlert.accountId,
        customer: {
          id: selectedAlert.counterpartyId,
          name: selectedAlert.counterpartyName,
        },
      },
    };

    return receivableInstallment;
  }, [selectedAlert]);

  const leadDaysLabel = settings?.notificationLeadDays
    ? `Janela: próximos ${settings.notificationLeadDays} dias`
    : null;

  return (
    <>
      <Tooltip title="Notificações de vencimento">
        <IconButton
          onClick={handleOpen}
          color="inherit"
          aria-label={`Notificações de vencimento (${badgeCount})`}
          sx={{ mr: { xs: 0.5, md: 1 } }}
        >
          <Badge
            badgeContent={badgeCount}
            color={badgeColor}
            max={99}
            data-testid="notification-badge"
            data-urgency={badgeColor}
          >
            <NotificationsIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Drawer
        anchor={isMobile ? 'bottom' : 'right'}
        open={open}
        onClose={handleClose}
        PaperProps={{
          sx: {
            display: 'flex',
            flexDirection: 'column',
            bgcolor: 'background.default',
            ...(isMobile
              ? {
                  width: '100%',
                  height: '92dvh',
                  maxHeight: '100dvh',
                  borderTopLeftRadius: 16,
                  borderTopRightRadius: 16,
                }
              : {
                  width: 460,
                  maxWidth: '100vw',
                  height: '100dvh',
                  borderRadius: 0,
                  borderLeft: 1,
                  borderColor: 'divider',
                }),
          },
        }}
      >
        <Box
          sx={{
            px: 2,
            pt: isMobile ? 1.25 : 2,
            pb: 1.5,
            bgcolor: 'background.paper',
            borderBottom: 1,
            borderColor: 'divider',
            flexShrink: 0,
          }}
        >
          {isMobile && (
            <Box
              sx={{
                width: 36,
                height: 4,
                borderRadius: 2,
                bgcolor: 'divider',
                mx: 'auto',
                mb: 1.25,
              }}
            />
          )}

          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="flex-start"
            spacing={1}
          >
            <Box minWidth={0}>
              <Typography variant="h6" fontWeight={700} component="h2">
                Alertas de vencimento
              </Typography>
              {leadDaysLabel && (
                <Typography variant="caption" color="text.secondary">
                  {leadDaysLabel}
                </Typography>
              )}
            </Box>

            <Stack direction="row" spacing={0.25} alignItems="center">
              <Tooltip title="Atualizar alertas">
                <IconButton
                  onClick={() => void refetch()}
                  disabled={isFetching}
                  aria-label="Atualizar alertas"
                  size={isMobile ? 'medium' : 'small'}
                  sx={isMobile ? { minWidth: 44, minHeight: 44 } : undefined}
                >
                  {isFetching ? (
                    <CircularProgress size={18} color="inherit" />
                  ) : (
                    <RefreshIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>

              {canOpenSettings && (
                <Tooltip title="Configurações de notificação">
                  <IconButton
                    onClick={handleOpenSettings}
                    aria-label="Configurações de notificação"
                    size={isMobile ? 'medium' : 'small'}
                    sx={isMobile ? { minWidth: 44, minHeight: 44 } : undefined}
                  >
                    <SettingsIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}

              <Tooltip title="Fechar">
                <IconButton
                  onClick={handleClose}
                  aria-label="Fechar notificações"
                  size={isMobile ? 'medium' : 'small'}
                  edge="end"
                  sx={isMobile ? { minWidth: 44, minHeight: 44 } : undefined}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>

          {alerts.length > 0 && !isLoading && (
            <Stack spacing={1.25} sx={{ mt: 1.5 }}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {summary.overdueTotal > 0 && (
                  <Box
                    sx={{
                      px: 1,
                      py: 0.5,
                      borderRadius: 1.5,
                      bgcolor: 'error.lighter',
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={600}
                      sx={{
                        color: 'error.main',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      Vencidas: {formatCurrency(summary.overdueTotal)}
                    </Typography>
                  </Box>
                )}
                {summary.dueTodayTotal > 0 && (
                  <Box
                    sx={{
                      px: 1,
                      py: 0.5,
                      borderRadius: 1.5,
                      bgcolor: 'warning.lighter',
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={600}
                      sx={{
                        color: 'warning.dark',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      Hoje: {formatCurrency(summary.dueTodayTotal)}
                    </Typography>
                  </Box>
                )}
                {summary.overdueTotal === 0 && summary.dueTodayTotal === 0 && (
                  <Box
                    sx={{
                      px: 1,
                      py: 0.5,
                      borderRadius: 1.5,
                      bgcolor: theme => alpha(theme.palette.primary.main, 0.08),
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={600}
                      sx={{
                        color: 'primary.main',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      Próximas: {formatCurrency(summary.upcomingTotal)}
                    </Typography>
                  </Box>
                )}
              </Stack>

              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={typeFilter}
                onChange={(_, value: AlertTypeFilter | null) => {
                  if (value) setTypeFilter(value);
                }}
                aria-label="Filtrar alertas por tipo"
              >
                <ToggleButton
                  value="ALL"
                  sx={{ minHeight: isMobile ? 40 : 32, fontSize: '0.8125rem' }}
                >
                  Todas ({alerts.length})
                </ToggleButton>
                <ToggleButton
                  value="PAYABLE"
                  sx={{ minHeight: isMobile ? 40 : 32, fontSize: '0.8125rem' }}
                >
                  A pagar ({summary.payableCount})
                </ToggleButton>
                <ToggleButton
                  value="RECEIVABLE"
                  sx={{ minHeight: isMobile ? 40 : 32, fontSize: '0.8125rem' }}
                >
                  A receber ({summary.receivableCount})
                </ToggleButton>
              </ToggleButtonGroup>

              <TextField
                size="small"
                fullWidth
                placeholder="Buscar fornecedor, cliente, categoria ou tag..."
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                inputProps={{
                  'aria-label': 'Buscar alertas de vencimento',
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: searchQuery ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Limpar busca"
                        onClick={() => setSearchQuery('')}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
              />
            </Stack>
          )}
        </Box>

        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            px: 2,
            pt: 2,
            pb: isMobile ? 'max(20px, env(safe-area-inset-bottom))' : 2,
          }}
        >
          {isLoading ? (
            <LoadingSkeletons />
          ) : isError && alerts.length === 0 ? (
            <Alert
              severity="error"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => void refetch()}
                >
                  Tentar novamente
                </Button>
              }
            >
              Não foi possível carregar os alertas de vencimento.
            </Alert>
          ) : alerts.length === 0 ? (
            <Stack
              spacing={1}
              alignItems="center"
              justifyContent="center"
              sx={{ py: 6, textAlign: 'center' }}
            >
              <CheckCircleOutlineIcon
                sx={{ fontSize: 40, color: 'success.main', opacity: 0.85 }}
              />
              <Typography variant="subtitle2" fontWeight={600}>
                Nenhum alerta ativo.
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Todas as parcelas dentro da janela configurada estão em dia.
              </Typography>
            </Stack>
          ) : (
            <>
              {isCalendarReauth && (
                <Alert
                  severity="warning"
                  icon={<EventBusyIcon fontSize="small" />}
                  sx={{ mb: 2 }}
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      onClick={() => {
                        handleClose();
                        navigate('/integrations');
                      }}
                      sx={{ minHeight: isMobile ? 40 : 30, fontWeight: 600 }}
                    >
                      Reconectar
                    </Button>
                  }
                >
                  Google Calendar precisa reconectar para sincronizar novos
                  lembretes.
                </Alert>
              )}

              {isCalendarActive && scopedAlerts.length > 0 && (
                <Box
                  data-testid="notification-calendar-bar"
                  sx={{
                    mb: 2,
                    p: 1.25,
                    borderRadius: 2,
                    border: 1,
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Stack spacing={1}>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      spacing={1}
                    >
                      <Stack
                        direction="row"
                        spacing={0.75}
                        alignItems="center"
                        minWidth={0}
                      >
                        <CalendarColorDot
                          color={calendarStatus?.calendarColor}
                          size={9}
                        />
                        <Typography variant="caption" fontWeight={700} noWrap>
                          {calendarName}
                        </Typography>
                      </Stack>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {calendarSummary.syncedCount} na agenda
                        {` • ${calendarSummary.pendingCount} pendente${calendarSummary.pendingCount === 1 ? '' : 's'}`}
                        {calendarSummary.overdueCount > 0
                          ? ` • ${calendarSummary.overdueCount} vencida${calendarSummary.overdueCount === 1 ? '' : 's'}`
                          : ''}
                      </Typography>
                    </Stack>

                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      spacing={1}
                      flexWrap="wrap"
                      useFlexGap
                    >
                      {(calendarSummary.pendingCount > 0 ||
                        calendarFilter === 'PENDING_CALENDAR') && (
                        <ToggleButtonGroup
                          exclusive
                          size="small"
                          value={calendarFilter}
                          onChange={(_, value: AlertCalendarFilter | null) => {
                            if (value) setCalendarFilter(value);
                          }}
                          aria-label="Filtrar por status do Google Calendar"
                        >
                          <ToggleButton
                            value="ALL"
                            sx={{
                              minHeight: isMobile ? 36 : 28,
                              px: 1.25,
                              fontSize: '0.75rem',
                              textTransform: 'none',
                            }}
                          >
                            Todos
                          </ToggleButton>
                          <ToggleButton
                            value="PENDING_CALENDAR"
                            sx={{
                              minHeight: isMobile ? 36 : 28,
                              px: 1.25,
                              fontSize: '0.75rem',
                              textTransform: 'none',
                            }}
                          >
                            Pendentes ({calendarSummary.pendingCount})
                          </ToggleButton>
                        </ToggleButtonGroup>
                      )}

                      {calendarSummary.eligibleAccountCount > 0 && (
                        <Button
                          size="small"
                          variant="contained"
                          color="primary"
                          startIcon={<EventAvailableIcon fontSize="small" />}
                          onClick={handleOpenBatchCalendarSync}
                          sx={{
                            ml: 'auto',
                            minHeight: isMobile ? 40 : 30,
                            fontWeight: 600,
                            textTransform: 'none',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          Sincronizar {calendarSummary.eligibleAccountCount}
                        </Button>
                      )}
                    </Stack>
                  </Stack>
                </Box>
              )}

              {filteredAlerts.length === 0 ? (
                <Stack
                  spacing={1.5}
                  alignItems="center"
                  justifyContent="center"
                  sx={{ py: 6, textAlign: 'center' }}
                >
                  <Typography variant="body2" color="text.secondary">
                    Nenhum alerta encontrado para os filtros aplicados.
                  </Typography>
                  {hasActiveFilters && (
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={handleClearFilters}
                    >
                      Limpar filtros
                    </Button>
                  )}
                </Stack>
              ) : (
                <>
                  <AlertSection
                    title="Vencidas"
                    items={groupedAlerts.overdue}
                    color="error.main"
                    canRegisterPayment={canRegisterPayment}
                    isMobile={isMobile}
                    calendarActive={isCalendarActive}
                    calendarName={calendarStatus?.calendarName}
                    calendarColor={calendarStatus?.calendarColor}
                    syncingAccountKey={syncingAccountKey}
                    retryingReminderId={retryingReminderId}
                    onRegisterPayment={handleOpenQuickPayment}
                    onViewAccount={handleViewAccount}
                    onSyncToCalendar={alert =>
                      void handleSyncSingleAlertToCalendar(alert)
                    }
                    onRetryCalendarReminder={handleRetryCalendarReminder}
                  />
                  <AlertSection
                    title="Vence hoje"
                    items={groupedAlerts.dueToday}
                    color="warning.dark"
                    canRegisterPayment={canRegisterPayment}
                    isMobile={isMobile}
                    calendarActive={isCalendarActive}
                    calendarName={calendarStatus?.calendarName}
                    calendarColor={calendarStatus?.calendarColor}
                    syncingAccountKey={syncingAccountKey}
                    retryingReminderId={retryingReminderId}
                    onRegisterPayment={handleOpenQuickPayment}
                    onViewAccount={handleViewAccount}
                    onSyncToCalendar={alert =>
                      void handleSyncSingleAlertToCalendar(alert)
                    }
                    onRetryCalendarReminder={handleRetryCalendarReminder}
                  />
                  <AlertSection
                    title="Próximas"
                    items={groupedAlerts.upcoming}
                    color="text.secondary"
                    canRegisterPayment={canRegisterPayment}
                    isMobile={isMobile}
                    calendarActive={isCalendarActive}
                    calendarName={calendarStatus?.calendarName}
                    calendarColor={calendarStatus?.calendarColor}
                    syncingAccountKey={syncingAccountKey}
                    retryingReminderId={retryingReminderId}
                    onRegisterPayment={handleOpenQuickPayment}
                    onViewAccount={handleViewAccount}
                    onSyncToCalendar={alert =>
                      void handleSyncSingleAlertToCalendar(alert)
                    }
                    onRetryCalendarReminder={handleRetryCalendarReminder}
                  />
                </>
              )}
            </>
          )}
        </Box>

        {total > alerts.length && (
          <Box
            sx={{
              px: 2,
              py: 1,
              bgcolor: 'background.paper',
              borderTop: 1,
              borderColor: 'divider',
              flexShrink: 0,
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Exibindo {alerts.length} de {total} alertas ativos.
            </Typography>
          </Box>
        )}
      </Drawer>

      {calendarStatus && isCalendarActive && (
        <NotificationCalendarSyncDialog
          open={calendarSyncDialogState.open}
          accounts={calendarSyncDialogState.accounts}
          ignoredSyncedCount={calendarSyncDialogState.ignoredSyncedCount}
          ignoredOverdueCount={calendarSyncDialogState.ignoredOverdueCount}
          statusData={calendarStatus}
          onClose={() =>
            setCalendarSyncDialogState(prev => ({ ...prev, open: false }))
          }
        />
      )}

      <QuickPaymentDialog
        open={quickPaymentDialogOpen}
        installment={selectedInstallment}
        type={
          selectedAlert?.accountType === 'PAYABLE' ? 'PAYABLE' : 'RECEIVABLE'
        }
        isSubmitting={createMutation.isPending}
        onSubmit={handleQuickPaymentSubmit}
        onClose={() => {
          setQuickPaymentDialogOpen(false);
          setOverpaymentConfirmOpen(false);
          setPendingPaymentData(null);
          setOverpaymentIssues([]);
          setSelectedNotificationId(null);
          setSelectedAlertFallback(null);
        }}
      />

      <ConfirmDialog
        open={overpaymentConfirmOpen}
        title="Valor maior que a conta"
        message={
          overpaymentIssues.length > 0
            ? `O valor informado é maior que o saldo da conta. Se continuar, o sistema vai atualizar o valor da parcela para ${
                overpaymentIssues.length > 1
                  ? 'os valores informados'
                  : 'o valor informado'
              } e registrar o pagamento/recebimento. Deseja confirmar?`
            : 'O valor informado é maior que o saldo da conta. Se continuar, o sistema vai atualizar o valor da parcela e registrar o pagamento/recebimento. Deseja confirmar?'
        }
        confirmLabel="Confirmar e Registrar"
        onConfirm={handleConfirmOverpayment}
        onCancel={handleCancelOverpayment}
        isLoading={createMutation.isPending}
      />
    </>
  );
}
