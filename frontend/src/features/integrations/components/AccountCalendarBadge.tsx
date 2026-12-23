import React from 'react';
import { Tooltip } from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import type { AccountCalendarState } from '../utils/accountCalendarState';

interface AccountCalendarBadgeProps {
  state: AccountCalendarState;
}

/**
 * Indicador discreto do status de integração do Google Calendar no nível da conta
 * para o usuário logado, evitando duplicação de lembretes sem exigir expandir parcelas.
 */
export const AccountCalendarBadge: React.FC<AccountCalendarBadgeProps> = ({
  state,
}) => {
  if (state.kind === 'synced') {
    const count = state.syncedCount || state.alreadyLinkedCount;
    const label =
      count === 1
        ? 'No seu Google Calendar (1 parcela)'
        : `No seu Google Calendar (${count} parcelas)`;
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
    return (
      <Tooltip title="Reconecte o Google Calendar em Integrações para sincronizar os lembretes desta conta">
        <EventBusyIcon
          aria-label="Google Calendar requer reconexão nesta conta"
          sx={{ fontSize: 16, color: 'warning.main', flexShrink: 0 }}
        />
      </Tooltip>
    );
  }

  if (state.kind === 'error') {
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
