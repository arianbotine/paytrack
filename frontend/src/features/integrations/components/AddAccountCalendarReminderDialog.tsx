import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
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
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import {
  type BatchAccountCalendarReminderItemResult,
  type CalendarAccountRouteType,
  type CalendarReminderMethod,
  type GoogleCalendarStatusResponse,
} from '../services/integrationsService';
import {
  useScheduleAccountCalendarReminders,
  useScheduleAccountCalendarRemindersBatch,
} from '../hooks/useGoogleCalendarIntegration';
import { ReminderOffsetsSelector } from './ReminderOffsetsSelector';
import { ReminderChannelToggle } from './ReminderChannelToggle';
import { CalendarColorDot } from './CalendarColorDot';
import {
  deriveAccountCalendarState,
  type AccountInstallmentCalendarInput,
} from '../utils/accountCalendarState';
import { useUIStore } from '@/lib/stores/uiStore';

export interface CalendarTargetAccount {
  id: string;
  counterpartyName: string;
  installments: readonly AccountInstallmentCalendarInput[];
}

interface AddAccountCalendarReminderDialogProps {
  open: boolean;
  accountType: CalendarAccountRouteType;
  accounts: readonly CalendarTargetAccount[];
  statusData?: GoogleCalendarStatusResponse;
  onClose: () => void;
  onSuccess?: () => void;
}

/**
 * Diálogo compacto unificado para adicionar lembretes no Google Calendar em
 * uma ou múltiplas contas selecionadas, com processamento resiliente, reenvio
 * direcionado e adaptação em tela cheia no mobile web.
 */
export const AddAccountCalendarReminderDialog: React.FC<
  AddAccountCalendarReminderDialogProps
> = ({ open, accountType, accounts, statusData, onClose, onSuccess }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { showNotification } = useUIStore();
  const singleMutation = useScheduleAccountCalendarReminders();
  const batchMutation = useScheduleAccountCalendarRemindersBatch();

  const [reminderHour, setReminderHour] = useState('09:00');
  const [offsetsMinutes, setOffsetsMinutes] = useState<number[]>([1440]);
  const [method, setMethod] = useState<CalendarReminderMethod>('POPUP');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reauthRequired, setReauthRequired] = useState(false);
  const [failedItems, setFailedItems] = useState<
    Array<{ accountId: string; counterpartyName: string; error: string }>
  >([]);
  const [succeededCount, setSucceededCount] = useState(0);

  const isBatch = accounts.length > 1;
  const isPending = singleMutation.isPending || batchMutation.isPending;

  useEffect(() => {
    if (!open) return;
    setReminderHour(statusData?.defaultReminderHour || '09:00');
    setOffsetsMinutes(
      statusData?.defaultOffsetsMinutes?.length
        ? statusData.defaultOffsetsMinutes
        : [1440]
    );
    setMethod(statusData?.defaultMethod || 'POPUP');
    setErrorMessage(null);
    setReauthRequired(false);
    setFailedItems([]);
    setSucceededCount(0);
  }, [open, statusData]);

  const summary = useMemo(() => {
    let eligibleInstallments = 0;
    let skippedPaid = 0;
    let skippedOverdue = 0;
    let alreadyLinked = 0;
    let eligibleAccounts = 0;

    for (const account of accounts) {
      const state = deriveAccountCalendarState(account.installments, statusData);
      eligibleInstallments += state.eligibleCount;
      skippedPaid += state.skippedPaidCount;
      skippedOverdue += state.skippedOverdueCount;
      alreadyLinked += state.alreadyLinkedCount;
      if (state.eligibleCount > 0) {
        eligibleAccounts += 1;
      }
    }

    return {
      eligibleInstallments,
      skippedPaid,
      skippedOverdue,
      alreadyLinked,
      eligibleAccounts,
    };
  }, [accounts, statusData]);

  const accountNameMap = useMemo(
    () => new Map(accounts.map(a => [a.id, a.counterpartyName])),
    [accounts]
  );

  const handleApiError = (error: unknown) => {
    const responseData = (
      error as { response?: { data?: { code?: string; message?: string } } }
    )?.response?.data;
    if (responseData?.code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED') {
      setReauthRequired(true);
    }
    setErrorMessage(
      responseData?.message ||
        'Não foi possível adicionar os lembretes no Google Calendar. Tente novamente.'
    );
  };

  const handleSubmit = async (retryAccountIds?: string[]) => {
    if (accounts.length === 0 || isPending) return;
    setErrorMessage(null);
    setReauthRequired(false);

    const payload = { reminderHour, offsetsMinutes, method };
    const targetIds = retryAccountIds ?? accounts.map(a => a.id);

    try {
      if (targetIds.length === 1 && !retryAccountIds) {
        const result = await singleMutation.mutateAsync({
          accountType,
          accountId: targetIds[0],
          payload,
        });

        if (result.reauthRequired) {
          setReauthRequired(true);
          setErrorMessage(
            'Sua conexão com o Google Calendar expirou. Reconecte para continuar.'
          );
          return;
        }

        if (result.failed > 0 && result.synced === 0) {
          setErrorMessage(
            'Não foi possível criar os lembretes desta conta no Google Calendar. Tente novamente.'
          );
          return;
        }

        if (result.failed > 0) {
          showNotification(
            `${result.synced} lembrete(s) criado(s); ${result.failed} falharam. Expanda as parcelas para reenviar.`,
            'warning'
          );
        } else if (result.requested === 0) {
          showNotification(
            'Nenhuma parcela futura em aberto elegível para adicionar ao Google Calendar.',
            'info'
          );
        } else {
          showNotification(
            result.synced === 1
              ? '1 lembrete adicionado ao seu Google Calendar.'
              : `${result.synced} lembretes adicionados ao seu Google Calendar.`,
            'success'
          );
        }

        onSuccess?.();
        onClose();
        return;
      }

      const batchResult = await batchMutation.mutateAsync({
        accountType,
        accountIds: targetIds,
        payload,
      });

      const failed = batchResult.results.filter(
        (item: BatchAccountCalendarReminderItemResult) =>
          item.status === 'FAILED' ||
          item.status === 'PARTIAL' ||
          item.status === 'REAUTH_REQUIRED'
      );

      setSucceededCount(prev =>
        retryAccountIds ? prev + batchResult.syncedAccounts : batchResult.syncedAccounts
      );

      if (batchResult.reauthRequired) {
        setReauthRequired(true);
      }

      if (failed.length === 0) {
        const totalSynced = retryAccountIds
          ? succeededCount + batchResult.syncedAccounts
          : batchResult.syncedAccounts;
        const skippedNote =
          batchResult.skippedAccounts > 0
            ? ` (${batchResult.skippedAccounts} já integrada${batchResult.skippedAccounts === 1 ? '' : 's'} ou sem parcelas futuras)`
            : '';
        showNotification(
          `${totalSynced} conta${totalSynced === 1 ? '' : 's'} adicionada${totalSynced === 1 ? '' : 's'} ao seu Google Calendar${skippedNote}.`,
          'success'
        );
        onSuccess?.();
        onClose();
        return;
      }

      setFailedItems(
        failed.map(item => ({
          accountId: item.accountId,
          counterpartyName:
            accountNameMap.get(item.accountId) || item.accountId,
          error:
            item.error || 'Falha ao sincronizar esta conta no Google Calendar.',
        }))
      );
    } catch (error) {
      handleApiError(error);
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
  if (summary.skippedOverdue > 0) {
    ignoredParts.push(
      `${summary.skippedOverdue} vencida${summary.skippedOverdue === 1 ? '' : 's'}`
    );
  }
  if (summary.skippedPaid > 0) {
    ignoredParts.push(
      `${summary.skippedPaid} paga${summary.skippedPaid === 1 ? '' : 's'}`
    );
  }
  if (summary.alreadyLinked > 0) {
    ignoredParts.push(
      `${summary.alreadyLinked} já integrada${summary.alreadyLinked === 1 ? '' : 's'}`
    );
  }

  const canSubmit =
    !isPending &&
    offsetsMinutes.length >= 1 &&
    (failedItems.length > 0 || summary.eligibleInstallments > 0);

  return (
    <Dialog
      open={open && accounts.length > 0}
      onClose={isPending ? undefined : onClose}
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
          pb: 1.5,
          pt: 1.5,
          pr: 1,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <EventAvailableIcon color="primary" fontSize="small" />
            <Typography variant="h6" component="span" fontWeight={600}>
              {isBatch
                ? `Adicionar ${accounts.length} contas`
                : 'Adicionar ao Google Calendar'}
            </Typography>
          </Stack>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            sx={{ mt: 0.25, minWidth: 0 }}
          >
            <CalendarColorDot color={statusData?.calendarColor} size={9} />
            <Typography variant="body2" color="text.secondary" noWrap>
              {isBatch
                ? `Agenda: ${statusData?.calendarName || 'PayTrack — Vencimentos'}`
                : `${accounts[0]?.counterpartyName ?? ''} • ${statusData?.calendarName || 'PayTrack — Vencimentos'}`}
            </Typography>
          </Stack>
        </Box>

        <IconButton
          aria-label="Fechar"
          onClick={onClose}
          disabled={isPending}
          sx={{ minWidth: 44, minHeight: 44, flexShrink: 0 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 2.5 }}>
        <Stack spacing={2.5}>
          {errorMessage && (
            <Alert severity="error" role="alert">
              <Stack spacing={0.75}>
                <Typography variant="body2">{errorMessage}</Typography>
                {reauthRequired && renderReconnectAction()}
              </Stack>
            </Alert>
          )}

          {failedItems.length > 0 ? (
            <Stack spacing={1.5}>
              {succeededCount > 0 && (
                <Alert severity="success">
                  {succeededCount} conta{succeededCount === 1 ? '' : 's'} já{' '}
                  {succeededCount === 1
                    ? 'foi sincronizada'
                    : 'foram sincronizadas'}{' '}
                  no seu Google Calendar e não {succeededCount === 1 ? 'será reenviada' : 'serão reenviadas'}.
                </Alert>
              )}
              <Alert severity="warning">
                <Typography variant="body2" fontWeight={600} sx={{ mb: 0.75 }}>
                  {failedItems.length}{' '}
                  {failedItems.length === 1
                    ? 'conta falhou'
                    : 'contas falharam'}{' '}
                  ao sincronizar:
                </Typography>
                <Stack spacing={0.5}>
                  {failedItems.map(item => (
                    <Typography key={item.accountId} variant="caption">
                      • <strong>{item.counterpartyName}:</strong> {item.error}
                    </Typography>
                  ))}
                </Stack>
                {reauthRequired && renderReconnectAction()}
              </Alert>
            </Stack>
          ) : (
            <>
              <Box
                sx={{
                  px: 1.5,
                  py: 1.25,
                  borderRadius: 2,
                  border: 1,
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Typography
                  variant="body2"
                  fontWeight={600}
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {summary.eligibleInstallments === 0
                    ? 'Nenhuma parcela futura em aberto elegível.'
                    : summary.eligibleInstallments === 1
                      ? 'Será criado 1 lembrete para parcela futura em aberto.'
                      : `Serão criados ${summary.eligibleInstallments} lembretes para parcelas futuras em aberto.`}
                </Typography>
                {ignoredParts.length > 0 && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 0.5 }}
                  >
                    Ignoradas: {ignoredParts.join(', ')}.
                  </Typography>
                )}
              </Box>

              <TextField
                label="Horário do aviso"
                type="time"
                size="small"
                value={reminderHour}
                disabled={isPending}
                onChange={e => setReminderHour(e.target.value)}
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
                disabled={isPending}
              />

              <Box>
                <Typography variant="body2" fontWeight={500} sx={{ mb: 1 }}>
                  Quando avisar antes do vencimento
                </Typography>
                <ReminderOffsetsSelector
                  compact={!isMobile}
                  value={offsetsMinutes}
                  disabled={isPending}
                  onChange={setOffsetsMinutes}
                />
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
          disabled={isPending}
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
            disabled={isPending || reauthRequired}
            onClick={() =>
              void handleSubmit(failedItems.map(item => item.accountId))
            }
            sx={{ minHeight: 44, fontWeight: 600 }}
            startIcon={
              isPending ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <EventAvailableIcon />
              )
            }
          >
            Tentar novamente ({failedItems.length})
          </Button>
        ) : (
          <Button
            variant="contained"
            color="primary"
            fullWidth={isMobile}
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
            sx={{ minHeight: 44, fontWeight: 600 }}
            startIcon={
              isPending ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <EventAvailableIcon />
              )
            }
          >
            {isBatch ? 'Adicionar selecionadas' : 'Adicionar lembretes'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};
