import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Stack } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/shared/components/PageHeader';
import { useUIStore } from '@/lib/stores/uiStore';
import { GoogleCalendarCard } from '../components/GoogleCalendarCard';
import { GOOGLE_CALENDAR_STATUS_KEY } from '../hooks/useGoogleCalendarIntegration';

const ERROR_REASON_MESSAGES: Record<string, string> = {
  access_denied: 'Conexão com o Google Calendar cancelada pelo usuário.',
  expired_state: 'A sessão de autorização expirou. Tente conectar novamente.',
  invalid_state: 'Retorno de autorização inválido. Tente conectar novamente.',
  missing_refresh_token:
    'O Google não retornou permissão offline. Tente reconectar novamente.',
  oauth_exchange_failed:
    'Não foi possível concluir a autorização com o Google. Tente novamente.',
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
        'Google Calendar conectado! Agenda "PayTrack — Vencimentos" pronta para uso.',
        'success'
      );
      queryClient.invalidateQueries({ queryKey: GOOGLE_CALENDAR_STATUS_KEY });
    } else if (status === 'error') {
      const reason = searchParams.get('reason') || '';
      showNotification(
        ERROR_REASON_MESSAGES[reason] ||
          'Não foi possível conectar ao Google Calendar.',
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
        title="Integrações"
        subtitle="Conecte serviços pessoais para receber lembretes dos seus vencimentos"
      />

      <Stack spacing={3}>
        <GoogleCalendarCard />
      </Stack>
    </Box>
  );
}
