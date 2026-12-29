import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Chip,
  Tooltip,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import type { AccountCalendarState } from '../utils/accountCalendarState';
import { useGoogleCalendarIntegration } from '../hooks/useGoogleCalendarIntegration';
import { normalizeGoogleCalendarColor } from '../utils/googleCalendarColors';
import { CalendarColorDot } from './CalendarColorDot';

interface AccountCalendarBadgeProps {
  state: AccountCalendarState;
  calendarColor?: string | null;
  calendarName?: string | null;
}

/**
 * Indicador do status de integração do Google Calendar no nível da conta para o
 * usuário logado. No desktop usa ícone compacto com tooltip; no mobile web usa
 * etiqueta legível sem depender de hover.
 */
export const AccountCalendarBadge: React.FC<AccountCalendarBadgeProps> = ({
  state,
  calendarColor: calendarColorProp,
  calendarName: calendarNameProp,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { data: statusData } = useGoogleCalendarIntegration(
    calendarColorProp === undefined && calendarNameProp === undefined
  );

  const resolvedColor = normalizeGoogleCalendarColor(
    calendarColorProp !== undefined
      ? calendarColorProp
      : statusData?.calendarColor
  );
  const resolvedCalendarName =
    calendarNameProp !== undefined
      ? calendarNameProp
      : statusData?.calendarName || 'Google Calendar';

  if (state.kind === 'synced') {
    const count = state.syncedCount || state.alreadyLinkedCount;
    const label =
      count === 1
        ? `${resolvedCalendarName} (1 parcela)`
        : `${resolvedCalendarName} (${count} parcelas)`;

    if (isMobile) {
      if (resolvedColor) {
        return (
          <Chip
            icon={
              <CalendarColorDot
                color={resolvedColor}
                size={9}
                sx={{ ml: 0.75, mr: -0.25 }}
              />
            }
            label="Na agenda"
            size="small"
            variant="outlined"
            aria-label={`Conta integrada à agenda ${resolvedCalendarName}`}
            sx={{
              height: 24,
              fontSize: '0.72rem',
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
          icon={<EventAvailableIcon sx={{ fontSize: 15 }} />}
          label="Na agenda"
          size="small"
          color="success"
          variant="outlined"
          aria-label="Conta integrada ao Google Calendar"
          sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600, flexShrink: 0 }}
        />
      );
    }

    if (resolvedColor) {
      return (
        <Tooltip title={label}>
          <Box
            component="span"
            aria-label={`Conta integrada à agenda ${resolvedCalendarName}`}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.4,
              px: 0.6,
              py: 0.2,
              borderRadius: 999,
              border: 1,
              borderColor: alpha(resolvedColor, 0.45),
              bgcolor: alpha(resolvedColor, 0.12),
              flexShrink: 0,
            }}
          >
            <CalendarColorDot color={resolvedColor} size={8} />
            <EventAvailableIcon sx={{ fontSize: 14, color: 'text.primary' }} />
          </Box>
        </Tooltip>
      );
    }

    return (
      <Tooltip title={label}>
        <EventAvailableIcon
          aria-label="Conta integrada ao Google Calendar"
          sx={{ fontSize: 16, color: 'success.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (state.kind === 'partial') {
    const partialTitle = `${resolvedCalendarName} — parcialmente integrada (${state.syncedCount} sincronizada${state.syncedCount === 1 ? '' : 's'}, ${state.eligibleCount} futura${state.eligibleCount === 1 ? '' : 's'} pendente${state.eligibleCount === 1 ? '' : 's'})`;

    if (isMobile) {
      if (resolvedColor) {
        return (
          <Chip
            icon={
              <CalendarColorDot
                color={resolvedColor}
                size={9}
                sx={{ ml: 0.75, mr: -0.25 }}
              />
            }
            label="Parcial"
            size="small"
            variant="outlined"
            aria-label={`Conta parcialmente integrada à agenda ${resolvedCalendarName}`}
            sx={{
              height: 24,
              fontSize: '0.72rem',
              fontWeight: 600,
              flexShrink: 0,
              color: 'text.primary',
              borderStyle: 'dashed',
              borderColor: alpha(resolvedColor, 0.6),
              bgcolor: alpha(resolvedColor, 0.08),
            }}
          />
        );
      }

      return (
        <Chip
          icon={<EventAvailableIcon sx={{ fontSize: 15 }} />}
          label="Parcial"
          size="small"
          color="info"
          variant="outlined"
          aria-label="Conta parcialmente integrada ao Google Calendar"
          sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600, flexShrink: 0 }}
        />
      );
    }

    if (resolvedColor) {
      return (
        <Tooltip title={partialTitle}>
          <Box
            component="span"
            aria-label={`Conta parcialmente integrada à agenda ${resolvedCalendarName}`}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.4,
              px: 0.6,
              py: 0.2,
              borderRadius: 999,
              border: '1px dashed',
              borderColor: alpha(resolvedColor, 0.6),
              bgcolor: alpha(resolvedColor, 0.08),
              flexShrink: 0,
            }}
          >
            <CalendarColorDot color={resolvedColor} size={8} />
            <EventAvailableIcon sx={{ fontSize: 14, color: 'text.primary' }} />
          </Box>
        </Tooltip>
      );
    }

    return (
      <Tooltip title={partialTitle}>
        <EventAvailableIcon
          aria-label="Conta parcialmente integrada ao Google Calendar"
          sx={{ fontSize: 16, color: 'info.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (state.kind === 'reauth_required') {
    if (isMobile) {
      return (
        <Chip
          icon={<EventBusyIcon sx={{ fontSize: 15 }} />}
          label="Reconectar"
          size="small"
          color="warning"
          variant="filled"
          clickable
          onClick={event => {
            event.stopPropagation();
            navigate('/integrations');
          }}
          aria-label="Google Calendar requer reconexão nesta conta"
          sx={{ height: 28, fontSize: '0.75rem', fontWeight: 600, flexShrink: 0 }}
        />
      );
    }

    return (
      <Tooltip title="Reconecte o Google Calendar para sincronizar os lembretes desta conta">
        <EventBusyIcon
          aria-label="Google Calendar requer reconexão nesta conta"
          sx={{ fontSize: 16, color: 'warning.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (state.kind === 'error') {
    if (isMobile) {
      return (
        <Chip
          icon={<EventBusyIcon sx={{ fontSize: 15 }} />}
          label="Erro agenda"
          size="small"
          color="error"
          variant="outlined"
          aria-label="Falha na sincronização do Google Calendar nesta conta"
          sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600, flexShrink: 0 }}
        />
      );
    }

    return (
      <Tooltip
        title={`Falha ao sincronizar ${state.failedCount} lembrete${state.failedCount === 1 ? '' : 's'}. Expanda as parcelas para reenviar.`}
      >
        <EventBusyIcon
          aria-label="Falha na sincronização do Google Calendar nesta conta"
          sx={{ fontSize: 16, color: 'error.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  return null;
};
