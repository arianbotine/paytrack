import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Stack } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/shared/components/PageHeader';
import { useUIStore } from '@/lib/stores/uiStore';
import { GoogleCalendarCard } from '../components/GoogleCalendarCard';
import { GOOGLE_CALENDAR_STATUS_KEY } from '../hooks/useGoogleCalendarIntegration';

const ERROR_REASON_MESSAGES: Record<string, string> = {
  access_denied:
    'Você cancelou a conexão com o Google Calendar. Toque em "Conectar com Google" quando quiser tentar novamente.',
  expired_state:
    'O tempo para concluir a conexão esgotou. Toque em "Conectar com Google" para tentar novamente.',
  invalid_state:
    'Não foi possível confirmar a conexão com o Google. Toque em "Conectar com Google" para tentar novamente.',
  missing_refresh_token:
    'O Google não liberou o acesso contínuo à sua agenda. Toque em "Conectar com Google" e aceite a permissão para ativar os lembretes.',
  oauth_exchange_failed:
    'Não foi possível concluir a conexão com o Google agora. Tente novamente em instantes.',
};

export function IntegrationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  useEffect(() => {
    const status = searchParams.get('status');
    if (!status) return;

    if (status === 'connected') {
      showNotification(
        'Google Calendar conectado! Sua agenda de vencimentos está pronta.',
        'success'
      );
      queryClient.invalidateQueries({ queryKey: GOOGLE_CALENDAR_STATUS_KEY });
    } else if (status === 'error') {
      const reason = searchParams.get('reason') || '';
      showNotification(
        ERROR_REASON_MESSAGES[reason] ||
          'Não foi possível conectar ao Google Calendar. Tente novamente em instantes.',
        'error'
      );
    }

    const cleaned = new URLSearchParams(searchParams);
    cleaned.delete('status');
    cleaned.delete('reason');
    setSearchParams(cleaned, { replace: true });
  }, [searchParams, setSearchParams, queryClient, showNotification]);

  return (
    <Box>
      <PageHeader
        title="Lembretes no Google Calendar"
        subtitle="Receba avisos dos seus vencimentos direto na sua agenda do Google"
      />

      <Stack spacing={3}>
        <GoogleCalendarCard />
      </Stack>
    </Box>
  );
}
