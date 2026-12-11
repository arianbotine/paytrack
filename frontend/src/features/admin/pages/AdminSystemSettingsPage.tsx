import { Alert, Box, Card, CardContent, Typography } from '@mui/material';
import { ToggleOn as ToggleOnIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { EmptyState } from '@/shared/components/EmptyState';

type SystemSettingsResponse = Record<string, unknown>;

export function AdminSystemSettingsPage() {
  const { isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-system-settings'],
    queryFn: async (): Promise<SystemSettingsResponse> => {
      const response = await api.get('/admin/system-settings');
      return response.data;
    },
  });

  return (
    <Box sx={{ maxWidth: 760 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" fontWeight="bold">
          Configurações do Sistema
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Gerencie configurações globais e feature flags da aplicação.
        </Typography>
      </Box>

      <Card>
        <CardContent>
          {isLoading ? (
            <Typography color="text.secondary">
              Carregando configurações...
            </Typography>
          ) : isError ? (
            <EmptyState
              variant="error"
              title="Erro ao carregar configurações"
              description="Não foi possível consultar as configurações globais do sistema."
              actionLabel="Tentar novamente"
              onAction={() => {
                void refetch();
              }}
            />
          ) : (
            <Box>
              <Alert severity="info" sx={{ mb: 2 }}>
                Esta área está preparada para receber futuras flags e
                configurações globais da plataforma.
              </Alert>
              <EmptyState
                icon={<ToggleOnIcon sx={{ fontSize: 64 }} />}
                title="Nenhuma configuração global disponível"
                description="Ainda não há feature flags ou parâmetros globais cadastrados para gerenciamento no momento."
              />
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
