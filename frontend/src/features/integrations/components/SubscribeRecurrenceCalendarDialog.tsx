import React, { useEffect, useState } from 'react';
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
import {
  type CalendarReminderMethod,
  type GoogleCalendarStatusResponse,
} from '../services/integrationsService';
import { useSubscribeRecurrenceCalendar } from '../hooks/useGoogleCalendarIntegration';
import { ReminderOffsetsSelector } from './ReminderOffsetsSelector';
import { ReminderChannelToggle } from './ReminderChannelToggle';
import { CalendarColorDot } from './CalendarColorDot';
import {
  RECURRENCE_FREQUENCY_LABELS,
  type AccountRecurrenceSummary,
} from '@/shared/utils/recurrenceUtils';
import { useUIStore } from '@/lib/stores/uiStore';

interface SubscribeRecurrenceCalendarDialogProps {
  open: boolean;
  recurrence: AccountRecurrenceSummary | null;
  counterpartyName: string;
  eligibleFutureCount: number;
  statusData?: GoogleCalendarStatusResponse;
  onClose: () => void;
  onSuccess?: () => void;
}

/**
 * Diálogo de inscrição em lembretes do Google Calendar para uma série
 * recorrente ativa, adaptado em tela cheia no mobile web.
 */
export const SubscribeRecurrenceCalendarDialog: React.FC<
  SubscribeRecurrenceCalendarDialogProps
> = ({
  open,
  recurrence,
  counterpartyName,
  eligibleFutureCount,
  statusData,
  onClose,
  onSuccess,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { showNotification } = useUIStore();
  const subscribeMutation = useSubscribeRecurrenceCalendar();

  const [reminderHour, setReminderHour] = useState('09:00');
  const [offsetsMinutes, setOffsetsMinutes] = useState<number[]>([1440]);
  const [method, setMethod] = useState<CalendarReminderMethod>('POPUP');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reauthRequired, setReauthRequired] = useState(false);

  const isPending = subscribeMutation.isPending;

  useEffect(() => {
    if (!open) return;
    setReminderHour(
      recurrence?.calendarSubscription?.reminderHour ||
        statusData?.defaultReminderHour ||
        '09:00'
    );
    setOffsetsMinutes(
      recurrence?.calendarSubscription?.offsetsMinutes?.length
        ? recurrence.calendarSubscription.offsetsMinutes
        : statusData?.defaultOffsetsMinutes?.length
          ? statusData.defaultOffsetsMinutes
          : [1440]
    );
    setMethod(
      recurrence?.calendarSubscription?.method ||
        statusData?.defaultMethod ||
        'POPUP'
    );
    setErrorMessage(null);
    setReauthRequired(false);
  }, [open, recurrence, statusData]);

  const handleSubmit = async () => {
    if (!recurrence || isPending) return;
    setErrorMessage(null);
    setReauthRequired(false);

    try {
      const result = await subscribeMutation.mutateAsync({
        recurrenceId: recurrence.id,
        payload: { reminderHour, offsetsMinutes, method },
      });

      if (result.reauthRequired) {
        setReauthRequired(true);
        setErrorMessage(
          'Sua conexão com o Google Calendar expirou. Reconecte em Integrações para continuar.'
        );
        return;
      }

      if (result.failed > 0 && result.synced === 0) {
        showNotification(
          `Inscrição ativada, mas ${result.failed} ocorrência(s) falharam ao sincronizar. Use "Sincronizar pendentes" na série para tentar novamente.`,
          'warning'
        );
      } else if (result.failed > 0) {
        showNotification(
          `Inscrição ativada: ${result.synced} lembrete(s) criado(s) e ${result.failed} com falha. Use "Sincronizar pendentes" para reenviar.`,
          'warning'
        );
      } else if (result.synced > 0) {
        showNotification(
          result.synced === 1
            ? 'Inscrição ativada com 1 lembrete no seu Google Calendar.'
            : `Inscrição ativada com ${result.synced} lembretes no seu Google Calendar.`,
          'success'
        );
      } else {
        showNotification(
          'Inscrição ativada. Futuras ocorrências em aberto serão sincronizadas automaticamente.',
          'success'
        );
      }

      onSuccess?.();
      onClose();
    } catch (error) {
      const responseData = (
        error as { response?: { data?: { code?: string; message?: string } } }
      )?.response?.data;
      if (responseData?.code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED') {
        setReauthRequired(true);
      }
      setErrorMessage(
        responseData?.message ||
          'Não foi possível ativar os lembretes desta recorrência no Google Calendar.'
      );
    }
  };

  const frequencyLabel = recurrence
    ? RECURRENCE_FREQUENCY_LABELS[recurrence.frequency]
    : '';
  const isIndefinite = recurrence?.endType === 'INDEFINITE';

  return (
    <Dialog
      open={open}
      onClose={isPending ? undefined : onClose}
      fullScreen={isMobile}
      fullWidth
      maxWidth="sm"
      PaperProps={{
        sx: {
          borderRadius: isMobile ? 0 : 2,
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
          py: 1.5,
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" minWidth={0}>
          <EventAvailableIcon color="primary" />
          <Typography variant="h6" fontWeight={600} noWrap>
            Lembretes da recorrência
          </Typography>
        </Stack>
        <IconButton
          onClick={onClose}
          disabled={isPending}
          aria-label="Fechar diálogo de lembretes da recorrência"
          sx={{ minWidth: 44, minHeight: 44 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ py: 2.5 }}>
        <Stack spacing={2.5} sx={{ mt: 0.5 }}>
          <Box
            sx={{
              p: 1.5,
              borderRadius: 1.5,
              border: 1,
              borderColor: 'divider',
              bgcolor: 'action.hover',
            }}
          >
            <Typography variant="subtitle2" fontWeight={600}>
              {counterpartyName}
            </Typography>
            {statusData?.calendarName && (
              <Stack
                direction="row"
                spacing={0.75}
                alignItems="center"
                sx={{ mt: 0.5 }}
              >
                <CalendarColorDot color={statusData.calendarColor} size={9} />
                <Typography variant="caption" color="text.secondary">
                  Agenda: {statusData.calendarName}
                </Typography>
              </Stack>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Série {frequencyLabel} ·{' '}
              {eligibleFutureCount > 0
                ? `${eligibleFutureCount} ocorrência${eligibleFutureCount > 1 ? 's' : ''} futura${eligibleFutureCount > 1 ? 's' : ''} em aberto será${eligibleFutureCount > 1 ? 'ão' : ''} agendada${eligibleFutureCount > 1 ? 's' : ''} agora.`
                : 'Nenhuma ocorrência futura em aberto no recorte atual.'}
            </Typography>
            {isIndefinite && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 0.75 }}
              >
                Novas ocorrências geradas automaticamente para esta série
                contínua também receberão lembretes no seu Google Calendar.
              </Typography>
            )}
          </Box>

          {errorMessage && (
            <Alert severity={reauthRequired ? 'warning' : 'error'}>
              <Typography variant="body2">{errorMessage}</Typography>
              {reauthRequired && (
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  fontWeight={600}
                  onClick={() => {
                    onClose();
                    navigate('/integrations');
                  }}
                  sx={{ mt: 0.5, display: 'inline-block' }}
                >
                  Ir para Integrações e reconectar
                </Link>
              )}
            </Alert>
          )}

          <TextField
            label="Horário do lembrete"
            type="time"
            value={reminderHour}
            onChange={e => setReminderHour(e.target.value)}
            disabled={isPending}
            fullWidth
            InputLabelProps={{ shrink: true }}
            inputProps={{
              style: { fontSize: isMobile ? '16px' : undefined },
            }}
          />

          <ReminderChannelToggle
            value={method}
            onChange={setMethod}
            disabled={isPending}
          />

          <ReminderOffsetsSelector
            value={offsetsMinutes}
            onChange={setOffsetsMinutes}
            disabled={isPending}
          />
        </Stack>
      </DialogContent>

      <DialogActions
        sx={{
          px: 2.5,
          py: 1.75,
          pb: isMobile ? 'calc(16px + env(safe-area-inset-bottom))' : 2,
          borderTop: 1,
          borderColor: 'divider',
          gap: 1,
        }}
      >
        <Button
          onClick={onClose}
          disabled={isPending}
          sx={{ minHeight: isMobile ? 44 : 36, textTransform: 'none' }}
        >
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={() => void handleSubmit()}
          disabled={isPending || offsetsMinutes.length === 0}
          startIcon={
            isPending ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <EventAvailableIcon />
            )
          }
          sx={{ minHeight: isMobile ? 44 : 36, textTransform: 'none' }}
        >
          {isPending ? 'Ativando lembretes...' : 'Ativar lembretes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
