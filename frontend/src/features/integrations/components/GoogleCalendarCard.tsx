import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  integrationsService,
  type CalendarReminderMethod,
} from '../services/integrationsService';
import {
  useDisconnectGoogleCalendar,
  useGoogleCalendarIntegration,
  useUpdateGoogleCalendarPreferences,
} from '../hooks/useGoogleCalendarIntegration';
import { ReminderOffsetsSelector } from './ReminderOffsetsSelector';
import { useUIStore } from '@/lib/stores/uiStore';

const COMMON_TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Belem',
  'America/Fortaleza',
  'America/Recife',
  'America/Cuiaba',
  'America/Rio_Branco',
  'UTC',
];

export const GoogleCalendarCard: React.FC = () => {
  const { showNotification } = useUIStore();
  const { data, isLoading, isError, refetch } = useGoogleCalendarIntegration();
  const updatePreferences = useUpdateGoogleCalendarPreferences();
  const disconnectMutation = useDisconnectGoogleCalendar();

  const browserTimeZone = useMemo(() => {
    try {
      return (
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'
      );
    } catch {
      return 'America/Sao_Paulo';
    }
  }, []);

  const [connecting, setConnecting] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [removeFutureEvents, setRemoveFutureEvents] = useState(false);

  const [timeZone, setTimeZone] = useState(browserTimeZone);
  const [defaultReminderHour, setDefaultReminderHour] = useState('09:00');
  const [defaultOffsetsMinutes, setDefaultOffsetsMinutes] = useState<number[]>([
    1440,
  ]);
  const [defaultMethod, setDefaultMethod] =
    useState<CalendarReminderMethod>('POPUP');
  const [autoEnableOnCreate, setAutoEnableOnCreate] = useState(false);

  useEffect(() => {
    if (!data) return;
    setTimeZone(data.timeZone || browserTimeZone);
    setDefaultReminderHour(data.defaultReminderHour || '09:00');
    setDefaultOffsetsMinutes(
      data.defaultOffsetsMinutes?.length ? data.defaultOffsetsMinutes : [1440]
    );
    setDefaultMethod(data.defaultMethod || 'POPUP');
    setAutoEnableOnCreate(Boolean(data.autoEnableOnCreate));
  }, [data, browserTimeZone]);

  const timeZoneOptions = useMemo(() => {
    const set = new Set([...COMMON_TIMEZONES, browserTimeZone, timeZone]);
    return Array.from(set).filter(Boolean);
  }, [browserTimeZone, timeZone]);

  const isDirty = useMemo(() => {
    if (!data || data.status === 'DISCONNECTED') return false;
    const offsetsChanged =
      JSON.stringify(defaultOffsetsMinutes) !==
      JSON.stringify(data.defaultOffsetsMinutes);
    return (
      timeZone !== data.timeZone ||
      defaultReminderHour !== data.defaultReminderHour ||
      defaultMethod !== data.defaultMethod ||
      autoEnableOnCreate !== data.autoEnableOnCreate ||
      offsetsChanged
    );
  }, [
    data,
    timeZone,
    defaultReminderHour,
    defaultOffsetsMinutes,
    defaultMethod,
    autoEnableOnCreate,
  ]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const { url } =
        await integrationsService.createGoogleCalendarConnectUrl(
          browserTimeZone
        );
      window.location.assign(url);
    } catch (error: unknown) {
      const message =
        (error as { response?: { data?: { message?: string } } })?.response
          ?.data?.message ||
        'Não foi possível iniciar a conexão com o Google Calendar.';
      showNotification(message, 'error');
      setConnecting(false);
    }
  };

  const handleSavePreferences = (event: React.FormEvent) => {
    event.preventDefault();
    updatePreferences.mutate({
      timeZone,
      defaultReminderHour,
      defaultOffsetsMinutes,
      defaultMethod,
      autoEnableOnCreate,
    });
  };

  const handleConfirmDisconnect = () => {
    disconnectMutation.mutate(removeFutureEvents, {
      onSuccess: () => {
        setDisconnectOpen(false);
        setRemoveFutureEvents(false);
      },
    });
  };

  if (isLoading) {
    return (
      <Card variant="outlined" sx={{ maxWidth: 760, borderRadius: 3 }}>
        <CardContent>
          <Stack spacing={2}>
            <Skeleton variant="text" width={240} height={32} />
            <Skeleton variant="text" width="85%" />
            <Skeleton variant="rounded" height={44} width={220} />
          </Stack>
        </CardContent>
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <Alert
        severity="error"
        sx={{ maxWidth: 760 }}
        action={
          <Button color="inherit" size="small" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        }
      >
        Não foi possível carregar o status da integração com o Google Calendar.
      </Alert>
    );
  }

  const statusChip =
    data.status === 'ACTIVE'
      ? { label: 'Conectado', color: 'success' as const }
      : data.status === 'REAUTH_REQUIRED'
        ? { label: 'Reconexão necessária', color: 'warning' as const }
        : { label: 'Não conectado', color: 'default' as const };

  return (
    <>
      <Card variant="outlined" sx={{ maxWidth: 760, borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            spacing={1.5}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 2,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'action.hover',
                  color: 'primary.main',
                }}
              >
                <EventAvailableIcon />
              </Box>
              <Box>
                <Typography variant="h6" fontWeight={600}>
                  Google Calendar
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Lembretes automáticos de vencimento sincronizados com suas contas
                </Typography>
              </Box>
            </Stack>

            <Chip
              label={statusChip.label}
              color={statusChip.color}
              size="small"
              sx={{ fontWeight: 600 }}
            />
          </Stack>

          <Divider sx={{ my: 2.5 }} />

          {!data.configured && (
            <Alert severity="info">
              A integração com o Google Calendar ainda não está configurada neste
              ambiente. Entre em contato com o administrador do sistema.
            </Alert>
          )}

          {data.configured && data.status === 'DISCONNECTED' && (
            <Stack spacing={2.5}>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '68ch' }}>
                O PayTrack cria uma agenda separada chamada{' '}
                <strong>PayTrack — Vencimentos</strong> apenas para seus
                lembretes financeiros. Não lemos nem alteramos nenhum outro
                compromisso do seu calendário pessoal.
              </Typography>

              <Box>
                <Button
                  variant="contained"
                  startIcon={<EventAvailableIcon />}
                  onClick={handleConnect}
                  disabled={connecting}
                >
                  {connecting
                    ? 'Redirecionando para o Google...'
                    : 'Conectar Google Calendar'}
                </Button>
              </Box>
            </Stack>
          )}

          {data.configured && data.status !== 'DISCONNECTED' && (
            <Stack spacing={3}>
              {data.status === 'REAUTH_REQUIRED' && (
                <Alert
                  severity="warning"
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      startIcon={<RefreshIcon fontSize="small" />}
                      onClick={handleConnect}
                      disabled={connecting}
                    >
                      Reconectar
                    </Button>
                  }
                >
                  {data.lastError ||
                    'A autorização do Google Calendar expirou ou foi revogada. Reconecte para retomar a sincronização.'}
                </Alert>
              )}

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: 'action.hover',
                }}
              >
                <Box>
                  <Typography variant="body2" fontWeight={600}>
                    {data.googleEmail || 'Conta Google conectada'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Agenda dedicada: {data.calendarName || 'PayTrack — Vencimentos'}
                  </Typography>
                </Box>

                <Button
                  size="small"
                  color="error"
                  variant="outlined"
                  startIcon={<LinkOffIcon fontSize="small" />}
                  onClick={() => setDisconnectOpen(true)}
                  disabled={disconnectMutation.isPending}
                >
                  Desconectar
                </Button>
              </Stack>

              <form onSubmit={handleSavePreferences}>
                <Stack spacing={2.5}>
                  <Typography variant="subtitle2" fontWeight={600}>
                    Preferências padrão dos lembretes
                  </Typography>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      label="Horário padrão"
                      type="time"
                      size="small"
                      value={defaultReminderHour}
                      onChange={e => setDefaultReminderHour(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                      helperText="Evita alertas de madrugada"
                      sx={{ minWidth: 160 }}
                    />

                    <FormControl size="small" sx={{ flex: 1, minWidth: 200 }}>
                      <InputLabel id="google-calendar-timezone-label">
                        Fuso horário
                      </InputLabel>
                      <Select
                        labelId="google-calendar-timezone-label"
                        label="Fuso horário"
                        value={timeZone}
                        onChange={e => setTimeZone(e.target.value)}
                      >
                        {timeZoneOptions.map(tz => (
                          <MenuItem key={tz} value={tz}>
                            {tz}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 190 }}>
                      <InputLabel id="google-calendar-method-label">
                        Canal de alerta
                      </InputLabel>
                      <Select
                        labelId="google-calendar-method-label"
                        label="Canal de alerta"
                        value={defaultMethod}
                        onChange={e =>
                          setDefaultMethod(
                            e.target.value as CalendarReminderMethod
                          )
                        }
                      >
                        <MenuItem value="POPUP">Notificação (popup)</MenuItem>
                        <MenuItem value="EMAIL">E-mail</MenuItem>
                        <MenuItem value="BOTH">Notificação e E-mail</MenuItem>
                      </Select>
                    </FormControl>
                  </Stack>

                  <Box>
                    <Typography
                      variant="body2"
                      fontWeight={500}
                      sx={{ mb: 1 }}
                    >
                      Quando avisar antes do vencimento
                    </Typography>
                    <ReminderOffsetsSelector
                      value={defaultOffsetsMinutes}
                      onChange={setDefaultOffsetsMinutes}
                    />
                  </Box>

                  <FormControlLabel
                    control={
                      <Switch
                        checked={autoEnableOnCreate}
                        onChange={e => setAutoEnableOnCreate(e.target.checked)}
                      />
                    }
                    label="Ativar lembrete no Google Calendar por padrão ao criar novas contas"
                  />

                  <Box>
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={!isDirty || updatePreferences.isPending}
                    >
                      {updatePreferences.isPending
                        ? 'Salvando...'
                        : 'Salvar preferências'}
                    </Button>
                  </Box>
                </Stack>
              </form>
            </Stack>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={disconnectOpen}
        onClose={() => !disconnectMutation.isPending && setDisconnectOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Desconectar Google Calendar</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              O PayTrack deixará de criar ou atualizar lembretes na sua conta
              Google. Você pode reconectar quando quiser.
            </Typography>
            <FormControlLabel
              control={
                <Checkbox
                  checked={removeFutureEvents}
                  onChange={e => setRemoveFutureEvents(e.target.checked)}
                />
              }
              label="Remover também eventos futuros pendentes da agenda PayTrack"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setDisconnectOpen(false)}
            disabled={disconnectMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={handleConfirmDisconnect}
            disabled={disconnectMutation.isPending}
          >
            {disconnectMutation.isPending ? 'Desconectando...' : 'Desconectar'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
