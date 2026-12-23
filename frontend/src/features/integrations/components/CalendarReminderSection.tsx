import React from 'react';
import {
  Alert,
  Box,
  Button,
  Collapse,
  FormControlLabel,
  Link,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import type {
  CalendarReminderMethod,
  GoogleCalendarStatusResponse,
} from '../services/integrationsService';
import { ReminderOffsetsSelector } from './ReminderOffsetsSelector';

export interface CalendarReminderFormState {
  enabled: boolean;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
}

export interface CalendarReminderSubmissionError {
  code: 'GOOGLE_CALENDAR_REAUTH_REQUIRED' | 'GOOGLE_CALENDAR_REMINDER_FAILED';
  message: string;
}

interface CalendarReminderSectionProps {
  statusData?: GoogleCalendarStatusResponse;
  value: CalendarReminderFormState;
  onChange: (next: CalendarReminderFormState) => void;
  pendingInstallmentsCount: number;
  allInstallmentsSettled: boolean;
  disabled?: boolean;
  submissionError?: CalendarReminderSubmissionError | null;
  onDismissError?: () => void;
}

export const CalendarReminderSection: React.FC<
  CalendarReminderSectionProps
> = ({
  statusData,
  value,
  onChange,
  pendingInstallmentsCount,
  allInstallmentsSettled,
  disabled = false,
  submissionError = null,
  onDismissError,
}) => {
  if (!statusData || !statusData.configured) {
    return null;
  }

  if (statusData.status === 'DISCONNECTED') {
    return (
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{
          px: 1.5,
          py: 1,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
          <EventAvailableIcon fontSize="small" color="disabled" />
          <Typography variant="body2" color="text.secondary">
            Lembrete no Google Calendar
          </Typography>
        </Stack>
        <Link
          href="/integrations"
          target="_blank"
          rel="noopener noreferrer"
          underline="hover"
          variant="body2"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            fontWeight: 500,
            flexShrink: 0,
          }}
        >
          Conectar Google Calendar
          <OpenInNewIcon sx={{ fontSize: 14 }} />
        </Link>
      </Stack>
    );
  }

  if (statusData.status === 'REAUTH_REQUIRED') {
    return (
      <Alert
        severity="warning"
        sx={{ py: 0.5, borderRadius: 2 }}
        action={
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
              whiteSpace: 'nowrap',
            }}
          >
            Reconectar
            <OpenInNewIcon sx={{ fontSize: 14 }} />
          </Link>
        }
      >
        Google Calendar precisa ser reconectado para agendar novos lembretes.
      </Alert>
    );
  }

  const switchDisabled = disabled || allInstallmentsSettled;
  const effectiveEnabled = value.enabled && !allInstallmentsSettled;
  const eventsCount = Math.max(0, pendingInstallmentsCount);

  return (
    <Box
      sx={{
        px: 1.5,
        py: 1,
        borderRadius: 2,
        border: 1,
        borderColor: submissionError
          ? 'error.main'
          : effectiveEnabled
            ? 'primary.main'
            : 'divider',
        transition: 'border-color 180ms ease',
      }}
    >
      {submissionError && (
        <Alert
          severity="error"
          role="alert"
          sx={{ mb: 1.25, borderRadius: 1.5 }}
        >
          <Stack spacing={1}>
            <Typography variant="body2">{submissionError.message}</Typography>
            <Stack
              direction="row"
              spacing={1}
              flexWrap="wrap"
              useFlexGap
              alignItems="center"
            >
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={disabled}
                onClick={() => {
                  onChange({ ...value, enabled: false });
                  onDismissError?.();
                }}
                sx={{ textTransform: 'none' }}
              >
                Desmarcar lembrete
              </Button>
              {submissionError.code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED' && (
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
                  }}
                >
                  Reconectar Google Calendar
                  <OpenInNewIcon sx={{ fontSize: 14 }} />
                </Link>
              )}
            </Stack>
          </Stack>
        </Alert>
      )}

      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
      >
        <FormControlLabel
          sx={{ m: 0 }}
          control={
            <Switch
              size="small"
              checked={effectiveEnabled}
              disabled={switchDisabled}
              onChange={e =>
                onChange({ ...value, enabled: e.target.checked })
              }
            />
          }
          label={
            <Stack direction="row" spacing={0.75} alignItems="center">
              <EventAvailableIcon
                fontSize="small"
                color={effectiveEnabled ? 'primary' : 'action'}
              />
              <Typography variant="body2" fontWeight={500}>
                Lembrete no Google Calendar
              </Typography>
            </Stack>
          }
        />

        {allInstallmentsSettled && (
          <Typography variant="caption" color="text.secondary">
            Parcelas já quitadas não geram lembrete
          </Typography>
        )}
      </Stack>

      <Collapse in={effectiveEnabled} timeout={180} unmountOnExit>
        <Stack spacing={1.25} sx={{ mt: 1.5, pt: 1.25, borderTop: 1, borderColor: 'divider' }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            alignItems={{ xs: 'stretch', sm: 'flex-start' }}
          >
            <TextField
              label="Horário"
              type="time"
              size="small"
              value={value.reminderHour}
              disabled={disabled}
              onChange={e =>
                onChange({ ...value, reminderHour: e.target.value })
              }
              InputLabelProps={{ shrink: true }}
              sx={{ width: { xs: '100%', sm: 130 }, flexShrink: 0 }}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <ReminderOffsetsSelector
                compact
                value={value.offsetsMinutes}
                disabled={disabled}
                onChange={offsetsMinutes =>
                  onChange({ ...value, offsetsMinutes })
                }
              />
            </Box>
          </Stack>

          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {eventsCount === 1
              ? `Criará 1 evento às ${value.reminderHour} na agenda ${statusData.calendarName || 'PayTrack — Vencimentos'}.`
              : `Criará ${eventsCount} eventos às ${value.reminderHour} na agenda ${statusData.calendarName || 'PayTrack — Vencimentos'} (1 por parcela pendente).`}
          </Typography>
        </Stack>
      </Collapse>
    </Box>
  );
};
