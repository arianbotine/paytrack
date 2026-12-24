import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Chip, Tooltip, useMediaQuery, useTheme } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import type { AccountCalendarState } from '../utils/accountCalendarState';

interface AccountCalendarBadgeProps {
  state: AccountCalendarState;
}

/**
 * Indicador do status de integração do Google Calendar no nível da conta para o
 * usuário logado. No desktop usa ícone compacto com tooltip; no mobile web usa
 * etiqueta legível sem depender de hover.
 */
export const AccountCalendarBadge: React.FC<AccountCalendarBadgeProps> = ({
  state,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();

  if (state.kind === 'synced') {
    const count = state.syncedCount || state.alreadyLinkedCount;
    const label =
      count === 1
        ? 'No seu Google Calendar (1 parcela)'
        : `No seu Google Calendar (${count} parcelas)`;

    if (isMobile) {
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
    if (isMobile) {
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

    return (
      <Tooltip
        title={`Parcialmente integrada (${state.syncedCount} sincronizada${state.syncedCount === 1 ? '' : 's'}, ${state.eligibleCount} futura${state.eligibleCount === 1 ? '' : 's'} pendente${state.eligibleCount === 1 ? '' : 's'})`}
      >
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
