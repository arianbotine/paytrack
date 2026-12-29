import { useEffect } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  FormControlLabel,
  FormHelperText,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useUIStore } from '@/lib/stores/uiStore';
import { useAuthStore } from '@/lib/stores/authStore';
import { PageHeader } from '@/shared/components/PageHeader';
import { useOrganizationSettings } from '../hooks/useOrganizationSettings';

const settingsSchema = z.object({
  notificationLeadDays: z.coerce.number().int().min(1).max(60),
  notificationPollingSeconds: z.coerce.number().int().min(15).max(300),
  showOverdueNotifications: z.boolean(),
  schedulingEnabled: z.boolean(),
});

type SettingsFormData = z.infer<typeof settingsSchema>;

export function OrganizationSettingsPage() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const role = useAuthStore(state => state.user?.currentOrganization?.role);

  const canEdit = role === 'OWNER' || role === 'ADMIN';
  const canToggleScheduling = role === 'OWNER';

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<SettingsFormData>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      notificationLeadDays: 7,
      notificationPollingSeconds: 60,
      showOverdueNotifications: true,
      schedulingEnabled: false,
    },
  });

  const { data, isLoading } = useOrganizationSettings();

  useEffect(() => {
    if (!data) return;

    reset({
      notificationLeadDays: data.notificationLeadDays,
      notificationPollingSeconds: data.notificationPollingSeconds,
      showOverdueNotifications: data.showOverdueNotifications,
      schedulingEnabled: Boolean(data.schedulingEnabled),
    });
  }, [data, reset]);

  const mutation = useMutation({
    mutationFn: (payload: Partial<SettingsFormData>) =>
      api.patch('/organization', payload),
    onSuccess: () => {
      showNotification('Configurações da organização atualizadas!', 'success');
      queryClient.invalidateQueries({ queryKey: ['organization'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error: any) => {
      const message =
        error?.response?.data?.message ||
        'Erro ao atualizar configurações da organização';
      showNotification(message, 'error');
    },
  });

  const onSubmit = (formData: SettingsFormData) => {
    const payload: Partial<SettingsFormData> = {
      notificationLeadDays: formData.notificationLeadDays,
      notificationPollingSeconds: formData.notificationPollingSeconds,
      showOverdueNotifications: formData.showOverdueNotifications,
    };

    if (canToggleScheduling) {
      payload.schedulingEnabled = formData.schedulingEnabled;
    }

    mutation.mutate(payload);
  };

  return (
    <Box>
      <PageHeader
        title="Configurações da Organização"
        subtitle="Defina alertas de vencimento e recursos ativos da organização"
      />

      <Card sx={{ maxWidth: 760 }}>
        <CardContent>
          {!canEdit && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Seu perfil não possui permissão para alterar estas configurações.
            </Alert>
          )}

          {isLoading ? (
            <Typography color="text.secondary">
              Carregando configurações...
            </Typography>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)}>
              <Stack spacing={3}>
                <Typography variant="subtitle1" fontWeight={600}>
                  Alertas de Vencimento
                </Typography>

                <Controller
                  name="notificationLeadDays"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      type="number"
                      label="Dias de antecedência"
                      inputProps={{ min: 1, max: 60 }}
                      error={!!errors.notificationLeadDays}
                      helperText={
                        errors.notificationLeadDays?.message ||
                        'Janela de aviso para contas próximas do vencimento (1 a 60 dias).'
                      }
                      disabled={!canEdit}
                      fullWidth
                    />
                  )}
                />

                <Controller
                  name="notificationPollingSeconds"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      type="number"
                      label="Intervalo de atualização (segundos)"
                      inputProps={{ min: 15, max: 300 }}
                      error={!!errors.notificationPollingSeconds}
                      helperText={
                        errors.notificationPollingSeconds?.message ||
                        'Frequência de atualização automática do centro de notificações (15 a 300s).'
                      }
                      disabled={!canEdit}
                      fullWidth
                    />
                  )}
                />

                <Controller
                  name="showOverdueNotifications"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={
                        <Switch
                          checked={field.value}
                          onChange={(_, checked) => field.onChange(checked)}
                          disabled={!canEdit}
                        />
                      }
                      label="Incluir contas vencidas nos alertas"
                    />
                  )}
                />

                <Divider />

                <Box>
                  <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                    Módulo de Agendamentos
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mb: 1.5 }}
                  >
                    Habilita a Agenda de atendimentos com clientes cadastrados,
                    controle de horários disponíveis, bloqueios e criação
                    vinculada de contas a receber. Desativar este módulo não
                    altera contas a receber já criadas.
                  </Typography>

                  <Controller
                    name="schedulingEnabled"
                    control={control}
                    render={({ field }) => (
                      <Box>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={field.value}
                              onChange={(_, checked) => field.onChange(checked)}
                              disabled={!canToggleScheduling}
                              inputProps={{
                                'aria-label': 'Ativar módulo de agendamentos',
                              }}
                            />
                          }
                          label="Ativar módulo de agendamentos"
                        />
                        {!canToggleScheduling && canEdit && (
                          <FormHelperText sx={{ mt: 0 }}>
                            Apenas o proprietário (OWNER) da organização pode
                            ativar ou desativar o módulo de agendamentos.
                          </FormHelperText>
                        )}
                      </Box>
                    )}
                  />
                </Box>

                <Stack direction="row" justifyContent="flex-end">
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={!canEdit || mutation.isPending || !isDirty}
                  >
                    Salvar configurações
                  </Button>
                </Stack>
              </Stack>
            </form>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
