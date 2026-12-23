import React from 'react';
import { IconButton, Stack, Tooltip, CircularProgress } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { CalendarReminderSummary } from '../services/integrationsService';
import { useRetryCalendarReminder } from '../hooks/useGoogleCalendarIntegration';
import { formatReminderOffset } from './ReminderOffsetsSelector';

interface InstallmentCalendarBadgeProps {
  reminder?: CalendarReminderSummary;
}

export const InstallmentCalendarBadge: React.FC<
  InstallmentCalendarBadgeProps
> = ({ reminder }) => {
  const retryMutation = useRetryCalendarReminder();

  if (!reminder) {
    return null;
  }

  const offsetsSummary = reminder.offsetsMinutes
    .map(formatReminderOffset)
    .join(', ');

  if (reminder.syncStatus === 'SYNCED') {
    return (
      <Tooltip
        title={`Lembrete no Google Calendar (${offsetsSummary} às ${reminder.reminderHour})`}
      >
        <EventAvailableIcon
          aria-label="Lembrete sincronizado no Google Calendar"
          sx={{ fontSize: 16, color: 'success.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (reminder.syncStatus === 'PENDING') {
    return (
      <Tooltip title="Lembrete do Google Calendar aguardando sincronização">
        <EventAvailableIcon
          aria-label="Lembrete aguardando sincronização"
          sx={{ fontSize: 16, color: 'text.disabled', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (reminder.syncStatus === 'REAUTH_REQUIRED') {
    return (
      <Tooltip title="Reconecte o Google Calendar em Integrações para sincronizar este lembrete">
        <EventBusyIcon
          aria-label="Google Calendar requer reconexão"
          sx={{ fontSize: 16, color: 'warning.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  return (
    <Stack direction="row" alignItems="center" spacing={0.25}>
      <Tooltip
        title={
          reminder.lastError
            ? `Falha ao sincronizar lembrete: ${reminder.lastError}`
            : 'Falha ao sincronizar lembrete com o Google Calendar'
        }
      >
        <EventBusyIcon
          aria-label="Falha na sincronização do lembrete"
          sx={{ fontSize: 16, color: 'error.main', flexShrink: 0 }}
        />
      </Tooltip>
      <Tooltip title="Reenviar lembrete para o Google Calendar">
        <span>
          <IconButton
            size="small"
            color="error"
            aria-label="Reenviar lembrete"
            disabled={retryMutation.isPending}
            onClick={e => {
              e.stopPropagation();
              retryMutation.mutate(reminder.id);
            }}
            sx={{ p: 0.25 }}
          >
            {retryMutation.isPending ? (
              <CircularProgress size={14} color="inherit" />
            ) : (
              <RefreshIcon sx={{ fontSize: 15 }} />
            )}
          </IconButton>
        </span>
      </Tooltip>
    </Stack>
  );
};
