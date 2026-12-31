import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import { formatLocalDate } from '@/shared/utils/dateUtils';
import { useUIStore } from '@/lib/stores/uiStore';
import {
  type BatchAccountCalendarReminderItemResult,
  type CalendarReminderMethod,
  type GoogleCalendarStatusResponse,
} from '@/features/integrations/services/integrationsService';
import { useScheduleAccountCalendarRemindersBatch } from '@/features/integrations/hooks/useGoogleCalendarIntegration';
import { CalendarColorDot } from '@/features/integrations/components/CalendarColorDot';
import { ReminderChannelToggle } from '@/features/integrations/components/ReminderChannelToggle';
import {
  formatReminderOffset,
  ReminderOffsetsSelector,
} from '@/features/integrations/components/ReminderOffsetsSelector';
import {
  formatInstallmentBadge,
  type CalendarSyncAccountItem,
} from '../utils/alertPresentation';

interface FailedAccountItem {
  key: string;
  accountType: 'PAYABLE' | 'RECEIVABLE';
  accountId: string;
  counterpartyName: string;
  error: string;
}

export interface NotificationCalendarSyncDialogProps {
  open: boolean;
  accounts: readonly CalendarSyncAccountItem[];
  ignoredSyncedCount: number;
  ignoredOverdueCount: number;
  statusData: GoogleCalendarStatusResponse;
  onClose: () => void;
}

function formatMethodLabel(method: CalendarReminderMethod): string {
  if (method === 'EMAIL') return 'E-mail';
  if (method === 'BOTH') return 'Notificação e e-mail';
  return 'Notificação';
}

function formatDefaultReminderSummary(
  reminderHour: string,
  offsetsMinutes: number[],
  method: CalendarReminderMethod
): string {
  const offsetsLabel = offsetsMinutes.map(formatReminderOffset).join(', ');
  return `${offsetsLabel} às ${reminderHour} • ${formatMethodLabel(method)}`;
}

/**
 * Diálogo de revisão transparente para sincronizar uma conta com múltiplas
 * parcelas futuras ou um lote misto (a pagar e a receber) a partir da
 * Central de Notificações de Vencimento.
 */
export function NotificationCalendarSyncDialog({
  open,
  accounts,
  ignoredSyncedCount,
  ignoredOverdueCount,
  statusData,
  onClose,
}: NotificationCalendarSyncDialogProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { showNotification } = useUIStore();
  const batchMutation = useScheduleAccountCalendarRemindersBatch();

  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [reminderHour, setReminderHour] = useState('09:00');
  const [offsetsMinutes, setOffsetsMinutes] = useState<number[]>([1440]);
  const [method, setMethod] = useState<CalendarReminderMethod>('POPUP');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reauthRequired, setReauthRequired] = useState(false);
  const [failedItems, setFailedItems] = useState<FailedAccountItem[]>([]);
  const [succeededCount, setSucceededCount] = useState(0);

  const isSingleAccount = accounts.length === 1;
  const calendarName = statusData.calendarName || 'PayTrack — Vencimentos';

  useEffect(() => {
    if (!open) return;
    setSelectedKeys(accounts.map(item => item.key));
    setCustomizeOpen(false);
    setReminderHour(statusData.defaultReminderHour || '09:00');
    setOffsetsMinutes(
      statusData.defaultOffsetsMinutes?.length
        ? statusData.defaultOffsetsMinutes
        : [1440]
    );
    setMethod(statusData.defaultMethod || 'POPUP');
    setIsSubmitting(false);
    setErrorMessage(null);
    setReauthRequired(false);
    setFailedItems([]);
    setSucceededCount(0);
  }, [open, accounts, statusData]);

  const selectedKeySet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const selectedAccounts = useMemo(
    () => accounts.filter(item => selectedKeySet.has(item.key)),
    [accounts, selectedKeySet]
  );

  const totalSelectedReminders = useMemo(
    () =>
      selectedAccounts.reduce(
        (acc, item) => acc + item.eligibleFutureInstallmentsCount,
        0
      ),
    [selectedAccounts]
  );

  const accountByKey = useMemo(
    () => new Map(accounts.map(item => [item.key, item])),
    [accounts]
  );

  const toggleAccountKey = (key: string) => {
    setSelectedKeys(prev =>
      prev.includes(key) ? prev.filter(item => item !== key) : [...prev, key]
    );
  };

  const toggleAll = () => {
    if (selectedKeys.length === accounts.length) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(accounts.map(item => item.key));
    }
  };

  const handleSubmit = async (retryItems?: FailedAccountItem[]) => {
    const targets: Array<{
      key: string;
      accountType: 'PAYABLE' | 'RECEIVABLE';
      accountId: string;
      counterpartyName: string;
    }> = retryItems
      ? retryItems
      : selectedAccounts.map(item => ({
          key: item.key,
          accountType: item.accountType,
          accountId: item.accountId,
          counterpartyName: item.counterpartyName,
        }));

    if (targets.length === 0 || isSubmitting || offsetsMinutes.length === 0) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setReauthRequired(false);

    const payableTargets = targets.filter(t => t.accountType === 'PAYABLE');
    const receivableTargets = targets.filter(
      t => t.accountType === 'RECEIVABLE'
    );
    const payload = { reminderHour, offsetsMinutes, method };

    const requests: Array<{
      accountType: 'PAYABLE' | 'RECEIVABLE';
      items: typeof targets;
      promise: ReturnType<typeof batchMutation.mutateAsync>;
    }> = [];

    if (payableTargets.length > 0) {
      requests.push({
        accountType: 'PAYABLE',
        items: payableTargets,
        promise: batchMutation.mutateAsync({
          accountType: 'payable',
          accountIds: payableTargets.map(t => t.accountId),
          payload,
        }),
      });
    }

    if (receivableTargets.length > 0) {
      requests.push({
        accountType: 'RECEIVABLE',
        items: receivableTargets,
        promise: batchMutation.mutateAsync({
          accountType: 'receivable',
          accountIds: receivableTargets.map(t => t.accountId),
          payload,
        }),
      });
    }

    try {
      const settled = await Promise.allSettled(requests.map(r => r.promise));
      let roundSynced = 0;
      let roundSkipped = 0;
      let roundReauth = false;
      const nextFailed: FailedAccountItem[] = [];

      settled.forEach((outcome, index) => {
        const requestMeta = requests[index];

        if (outcome.status === 'fulfilled') {
          const result = outcome.value;
          roundSynced += result.syncedAccounts;
          roundSkipped += result.skippedAccounts;
          if (result.reauthRequired) {
            roundReauth = true;
          }

          result.results
            .filter(
              (item: BatchAccountCalendarReminderItemResult) =>
                item.status === 'FAILED' ||
                item.status === 'PARTIAL' ||
                item.status === 'REAUTH_REQUIRED'
            )
            .forEach(item => {
              const key = `${requestMeta.accountType}:${item.accountId}`;
              const accountMeta = accountByKey.get(key);
              nextFailed.push({
                key,
                accountType: requestMeta.accountType,
                accountId: item.accountId,
                counterpartyName:
                  accountMeta?.counterpartyName || item.accountId,
                error:
                  item.error ||
                  'Não foi possível sincronizar esta conta no Google Calendar.',
              });
            });
          return;
        }

        const responseData = (
          outcome.reason as {
            response?: { data?: { code?: string; message?: string } };
          }
        )?.response?.data;

        if (responseData?.code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED') {
          roundReauth = true;
        }

        const reasonMessage =
          responseData?.message ||
          'Erro ao comunicar com o Google Calendar. Tente novamente.';

        requestMeta.items.forEach(target => {
          nextFailed.push({
            key: target.key,
            accountType: target.accountType,
            accountId: target.accountId,
            counterpartyName: target.counterpartyName,
            error: reasonMessage,
          });
        });
      });

      const totalSynced = retryItems
        ? succeededCount + roundSynced
        : roundSynced;
      setSucceededCount(totalSynced);

      if (roundReauth) {
        setReauthRequired(true);
      }

      if (nextFailed.length === 0) {
        const summaryLabel = formatDefaultReminderSummary(
          reminderHour,
          offsetsMinutes,
          method
        );
        if (totalSynced === 0 && roundSkipped > 0) {
          showNotification(
            'As contas selecionadas já estavam sincronizadas ou sem parcelas futuras elegíveis.',
            'info'
          );
        } else {
          showNotification(
            totalSynced === 1
              ? `1 conta sincronizada em ${calendarName} (${summaryLabel}).`
              : `${totalSynced} contas sincronizadas em ${calendarName} (${summaryLabel}).`,
            'success'
          );
        }
        onClose();
        return;
      }

      setFailedItems(nextFailed);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderReconnectAction = () => {
    if (isMobile) {
      return (
        <Button
          size="small"
          color="inherit"
          variant="outlined"
          onClick={() => {
            onClose();
            navigate('/integrations');
          }}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            width: 'fit-content',
            minHeight: 40,
            mt: 0.5,
          }}
        >
          Reconectar Google Calendar
        </Button>
      );
    }

    return (
      <Link
        href="/integrations"
        target="_blank"
        rel="noopener noreferrer"
        color="inherit"
        underline="always"
        variant="body2"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          fontWeight: 600,
          width: 'fit-content',
          mt: 0.5,
        }}
      >
        Reconectar Google Calendar
        <OpenInNewIcon sx={{ fontSize: 14 }} />
      </Link>
    );
  };

  const ignoredParts: string[] = [];
  if (ignoredSyncedCount > 0) {
    ignoredParts.push(
      `${ignoredSyncedCount} já sincronizada${ignoredSyncedCount === 1 ? '' : 's'}`
    );
  }
  if (ignoredOverdueCount > 0) {
    ignoredParts.push(
      `${ignoredOverdueCount} vencida${ignoredOverdueCount === 1 ? '' : 's'}`
    );
  }

  const reminderSummary = formatDefaultReminderSummary(
    reminderHour,
    offsetsMinutes,
    method
  );

  const canConfirm =
    !isSubmitting &&
    offsetsMinutes.length >= 1 &&
    (failedItems.length > 0 || selectedAccounts.length > 0);

  return (
    <Dialog
      open={open && accounts.length > 0}
      onClose={isSubmitting ? undefined : onClose}
      fullScreen={isMobile}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: isMobile ? 0 : 2,
        },
      }}
    >
      <DialogTitle
        sx={{
          py: 1.5,
          pr: 1,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Box minWidth={0}>
          <Stack direction="row" spacing={1} alignItems="center">
            <EventAvailableIcon color="primary" fontSize="small" />
            <Typography variant="h6" component="span" fontWeight={700}>
              Sincronizar com Google Calendar
            </Typography>
          </Stack>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            sx={{ mt: 0.25, minWidth: 0 }}
          >
            <CalendarColorDot color={statusData.calendarColor} size={9} />
            <Typography variant="body2" color="text.secondary" noWrap>
              {calendarName}
            </Typography>
          </Stack>
        </Box>

        <IconButton
          aria-label="Fechar revisão de sincronização"
          onClick={onClose}
          disabled={isSubmitting}
          sx={{ minWidth: 44, minHeight: 44, flexShrink: 0 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 2.5 }}>
        <Stack spacing={2}>
          {errorMessage && (
            <Alert severity="error" role="alert">
              <Stack spacing={0.5}>
                <Typography variant="body2">{errorMessage}</Typography>
                {reauthRequired && renderReconnectAction()}
              </Stack>
            </Alert>
          )}

          {failedItems.length > 0 ? (
            <Stack spacing={1.5}>
              {succeededCount > 0 && (
                <Alert severity="success">
                  {succeededCount} conta{succeededCount === 1 ? '' : 's'}{' '}
                  sincronizada{succeededCount === 1 ? '' : 's'} com sucesso e
                  não{' '}
                  {succeededCount === 1 ? 'será reenviada' : 'serão reenviadas'}
                  .
                </Alert>
              )}
              <Alert severity="warning">
                <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>
                  {failedItems.length}{' '}
                  {failedItems.length === 1
                    ? 'conta não pôde ser sincronizada:'
                    : 'contas não puderam ser sincronizadas:'}
                </Typography>
                <Stack spacing={0.5}>
                  {failedItems.map(item => (
                    <Typography key={item.key} variant="caption">
                      • <strong>{item.counterpartyName}:</strong> {item.error}
                    </Typography>
                  ))}
                </Stack>
                {reauthRequired && renderReconnectAction()}
              </Alert>
            </Stack>
          ) : (
            <>
              <Stack spacing={1}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                >
                  <Typography
                    variant="subtitle2"
                    fontWeight={700}
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {isSingleAccount
                      ? `Serão criados ${totalSelectedReminders} lembretes futuros`
                      : `O que será sincronizado (${selectedAccounts.length} de ${accounts.length})`}
                  </Typography>
                  {!isSingleAccount && (
                    <Button
                      size="small"
                      onClick={toggleAll}
                      disabled={isSubmitting}
                      sx={{ minHeight: isMobile ? 36 : 28 }}
                    >
                      {selectedKeys.length === accounts.length
                        ? 'Desmarcar todas'
                        : 'Selecionar todas'}
                    </Button>
                  )}
                </Stack>

                <Box
                  sx={{
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    overflow: 'hidden',
                  }}
                >
                  {accounts.map((account, index) => {
                    const checked = selectedKeySet.has(account.key);
                    const extraFutureCount =
                      account.eligibleFutureInstallmentsCount - 1;
                    const installmentLabel = formatInstallmentBadge(
                      account.installmentNumber,
                      account.totalInstallments
                    );

                    return (
                      <Box
                        key={account.key}
                        onClick={() => {
                          if (!isSingleAccount && !isSubmitting) {
                            toggleAccountKey(account.key);
                          }
                        }}
                        sx={{
                          px: 1.5,
                          py: 1.25,
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 1,
                          cursor: isSingleAccount ? 'default' : 'pointer',
                          borderTop: index > 0 ? 1 : 0,
                          borderColor: 'divider',
                          bgcolor:
                            checked || isSingleAccount
                              ? 'background.paper'
                              : theme =>
                                  alpha(
                                    theme.palette.action.disabledBackground,
                                    0.25
                                  ),
                          transition: 'background-color 150ms ease',
                          '&:hover': isSingleAccount
                            ? undefined
                            : { bgcolor: 'action.hover' },
                        }}
                      >
                        {!isSingleAccount && (
                          <Checkbox
                            size="small"
                            checked={checked}
                            disabled={isSubmitting}
                            onClick={event => event.stopPropagation()}
                            onChange={() => toggleAccountKey(account.key)}
                            inputProps={{
                              'aria-label': `Selecionar ${account.counterpartyName}`,
                            }}
                            sx={{ p: 0.5, mt: -0.25 }}
                          />
                        )}

                        <Box flex={1} minWidth={0}>
                          <Stack
                            direction="row"
                            justifyContent="space-between"
                            alignItems="baseline"
                            spacing={1}
                          >
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              noWrap
                              title={account.counterpartyName}
                            >
                              {account.counterpartyName}
                            </Typography>
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              sx={{
                                fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {formatCurrency(account.pendingAmount)}
                            </Typography>
                          </Stack>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{
                              display: 'block',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {account.accountType === 'PAYABLE'
                              ? 'A pagar'
                              : 'A receber'}{' '}
                            • {formatLocalDate(account.nextDueDate)} •{' '}
                            {installmentLabel}
                            {extraFutureCount > 0 &&
                              ` (envia +${extraFutureCount} parcela${extraFutureCount === 1 ? '' : 's'} futura${extraFutureCount === 1 ? '' : 's'})`}
                          </Typography>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>

                {ignoredParts.length > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    Ignoradas automaticamente: {ignoredParts.join(' • ')}.
                  </Typography>
                )}
              </Stack>

              <Box
                sx={{
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 2,
                  px: 1.5,
                  py: 1.25,
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  spacing={1}
                >
                  <Box minWidth={0}>
                    <Typography variant="caption" color="text.secondary">
                      Padrão de aviso
                    </Typography>
                    <Typography variant="body2" fontWeight={600}>
                      {reminderSummary}
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    endIcon={
                      customizeOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />
                    }
                    onClick={() => setCustomizeOpen(prev => !prev)}
                    disabled={isSubmitting}
                    sx={{
                      flexShrink: 0,
                      minHeight: isMobile ? 40 : 32,
                      textTransform: 'none',
                    }}
                  >
                    Alterar aviso
                  </Button>
                </Stack>

                <Collapse in={customizeOpen}>
                  <Stack spacing={2} sx={{ pt: 2 }}>
                    <TextField
                      label="Horário do aviso"
                      type="time"
                      size="small"
                      value={reminderHour}
                      disabled={isSubmitting}
                      onChange={event => setReminderHour(event.target.value)}
                      InputLabelProps={{ shrink: true }}
                      sx={{
                        width: { xs: '100%', sm: 160 },
                        '& .MuiInputBase-input': {
                          fontSize: { xs: '1rem', md: '0.875rem' },
                        },
                      }}
                    />

                    <ReminderChannelToggle
                      value={method}
                      onChange={setMethod}
                      disabled={isSubmitting}
                    />

                    <Box>
                      <Typography
                        variant="body2"
                        fontWeight={500}
                        sx={{ mb: 1 }}
                      >
                        Quando avisar antes do vencimento
                      </Typography>
                      <ReminderOffsetsSelector
                        compact={!isMobile}
                        value={offsetsMinutes}
                        disabled={isSubmitting}
                        onChange={setOffsetsMinutes}
                      />
                    </Box>
                  </Stack>
                </Collapse>
              </Box>
            </>
          )}
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: 2.5,
          py: 1.5,
          borderTop: 1,
          borderColor: 'divider',
          paddingBottom: isMobile
            ? 'calc(12px + env(safe-area-inset-bottom))'
            : 1.5,
          flexDirection: { xs: 'column-reverse', sm: 'row' },
          gap: 1,
        }}
      >
        <Button
          onClick={onClose}
          disabled={isSubmitting}
          color="inherit"
          fullWidth={isMobile}
          sx={{ minHeight: 44 }}
        >
          {failedItems.length > 0 ? 'Fechar' : 'Cancelar'}
        </Button>

        {failedItems.length > 0 ? (
          <Button
            variant="contained"
            color="primary"
            fullWidth={isMobile}
            disabled={isSubmitting || reauthRequired}
            onClick={() => void handleSubmit(failedItems)}
            startIcon={
              isSubmitting ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <EventAvailableIcon />
              )
            }
            sx={{ minHeight: 44, fontWeight: 600 }}
          >
            Tentar novamente ({failedItems.length})
          </Button>
        ) : (
          <Button
            variant="contained"
            color="primary"
            fullWidth={isMobile}
            disabled={!canConfirm}
            onClick={() => void handleSubmit()}
            startIcon={
              isSubmitting ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <EventAvailableIcon />
              )
            }
            sx={{ minHeight: 44, fontWeight: 600 }}
          >
            {isSingleAccount
              ? `Sincronizar (${totalSelectedReminders})`
              : `Sincronizar ${selectedAccounts.length} conta${selectedAccounts.length === 1 ? '' : 's'}`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
