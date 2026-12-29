import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Stack,
  Tooltip,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { CalendarReminderSummary } from '../services/integrationsService';
import {
  useGoogleCalendarIntegration,
  useRetryCalendarReminder,
} from '../hooks/useGoogleCalendarIntegration';
import { normalizeGoogleCalendarColor } from '../utils/googleCalendarColors';
import { CalendarColorDot } from './CalendarColorDot';
import { formatReminderOffset } from './ReminderOffsetsSelector';

interface InstallmentCalendarBadgeProps {
  reminder?: CalendarReminderSummary;
  calendarColor?: string | null;
  calendarName?: string | null;
}

export const InstallmentCalendarBadge: React.FC<
  InstallmentCalendarBadgeProps
> = ({
  reminder,
  calendarColor: calendarColorProp,
  calendarName: calendarNameProp,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const retryMutation = useRetryCalendarReminder();
  const { data: statusData } = useGoogleCalendarIntegration(
    Boolean(reminder) &&
      calendarColorProp === undefined &&
      calendarNameProp === undefined
  );

  if (!reminder) {
    return null;
  }

  const resolvedColor = normalizeGoogleCalendarColor(
    calendarColorProp !== undefined
      ? calendarColorProp
      : statusData?.calendarColor
  );
  const resolvedCalendarName =
    calendarNameProp !== undefined
      ? calendarNameProp
      : statusData?.calendarName || 'Google Calendar';

  const offsetsSummary = reminder.offsetsMinutes
    .map(formatReminderOffset)
    .join(', ');

  if (reminder.syncStatus === 'SYNCED') {
    if (isMobile) {
      if (resolvedColor) {
        return (
          <Chip
            icon={
              <CalendarColorDot
                color={resolvedColor}
                size={8}
                sx={{ ml: 0.6, mr: -0.25 }}
              />
            }
            label="Na agenda"
            size="small"
            variant="outlined"
            aria-label={`Lembrete sincronizado na agenda ${resolvedCalendarName}`}
            sx={{
              height: 22,
              fontSize: '0.7rem',
              fontWeight: 600,
              flexShrink: 0,
              color: 'text.primary',
              borderColor: alpha(resolvedColor, 0.45),
              bgcolor: alpha(resolvedColor, 0.12),
            }}
          />
        );
      }

      return (
        <Chip
          icon={<EventAvailableIcon sx={{ fontSize: 14 }} />}
          label="Na agenda"
          size="small"
          color="success"
          variant="outlined"
          aria-label="Lembrete sincronizado no Google Calendar"
          sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, flexShrink: 0 }}
        />
      );
    }

    const syncedTitle = `${resolvedCalendarName} (${offsetsSummary} às ${reminder.reminderHour})`;

    if (resolvedColor) {
      return (
        <Tooltip title={syncedTitle}>
          <Box
            component="span"
            aria-label={`Lembrete sincronizado na agenda ${resolvedCalendarName}`}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.35,
              px: 0.55,
              py: 0.15,
              borderRadius: 999,
              border: 1,
              borderColor: alpha(resolvedColor, 0.45),
              bgcolor: alpha(resolvedColor, 0.12),
              flexShrink: 0,
            }}
          >
            <CalendarColorDot color={resolvedColor} size={7} />
            <EventAvailableIcon sx={{ fontSize: 14, color: 'text.primary' }} />
          </Box>
        </Tooltip>
      );
    }

    return (
      <Tooltip title={syncedTitle}>
        <EventAvailableIcon
          aria-label="Lembrete sincronizado no Google Calendar"
          sx={{ fontSize: 16, color: 'success.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (reminder.syncStatus === 'PENDING') {
    if (isMobile) {
      return (
        <Chip
          icon={<EventAvailableIcon sx={{ fontSize: 14 }} />}
          label="Pendente"
          size="small"
          variant="outlined"
          aria-label="Lembrete aguardando sincronização"
          sx={{ height: 22, fontSize: '0.7rem', flexShrink: 0 }}
        />
      );
    }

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
    if (isMobile) {
      return (
        <Button
          size="small"
          variant="outlined"
          color="warning"
          startIcon={<EventBusyIcon sx={{ fontSize: 16 }} />}
          onClick={e => {
            e.stopPropagation();
            navigate('/integrations');
          }}
          sx={{
            minHeight: 44,
            textTransform: 'none',
            fontWeight: 600,
            px: 1.5,
            flexShrink: 0,
          }}
        >
          Reconectar
        </Button>
      );
    }

    return (
      <Tooltip title="Reconecte o Google Calendar para sincronizar este lembrete">
        <EventBusyIcon
          aria-label="Google Calendar requer reconexão"
          sx={{ fontSize: 16, color: 'warning.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (isMobile) {
    return (
      <Button
        size="small"
        variant="outlined"
        color="error"
        aria-label="Reenviar lembrete"
        disabled={retryMutation.isPending}
        startIcon={
          retryMutation.isPending ? (
            <CircularProgress size={14} color="inherit" />
          ) : (
            <RefreshIcon sx={{ fontSize: 16 }} />
          )
        }
        onClick={e => {
          e.stopPropagation();
          retryMutation.mutate(reminder.id);
        }}
        sx={{
          minHeight: 44,
          textTransform: 'none',
          fontWeight: 600,
          px: 1.5,
          flexShrink: 0,
        }}
      >
        Reenviar
      </Button>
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
