import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  LinearProgress,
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
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import {
  integrationsService,
  type CalendarReminderMethod,
  type GoogleCalendarValidationDetails,
} from '../services/integrationsService';
import {
  useDisconnectGoogleCalendar,
  useGoogleCalendarIntegration,
  useUpdateGoogleCalendarPreferences,
  useValidateGoogleCalendarConnection,
} from '../hooks/useGoogleCalendarIntegration';
import { ReminderOffsetsSelector } from './ReminderOffsetsSelector';
import { useUIStore } from '@/lib/stores/uiStore';

const DEFAULT_CALENDAR_NAME = 'PayTrack — Vencimentos';
const MAX_CALENDAR_NAME_LENGTH = 120;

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
  const validateMutation = useValidateGoogleCalendarConnection();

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
  const [validationDetails, setValidationDetails] =
    useState<GoogleCalendarValidationDetails | null>(null);

  const [connectCalendarName, setConnectCalendarName] = useState(
    DEFAULT_CALENDAR_NAME
  );
  const [calendarName, setCalendarName] = useState(DEFAULT_CALENDAR_NAME);
  const [timeZone, setTimeZone] = useState(browserTimeZone);
  const [defaultReminderHour, setDefaultReminderHour] = useState('09:00');
  const [defaultOffsetsMinutes, setDefaultOffsetsMinutes] = useState<number[]>([
    1440,
  ]);
  const [defaultMethod, setDefaultMethod] =
    useState<CalendarReminderMethod>('POPUP');
  const [autoEnableOnCreate, setAutoEnableOnCreate] = useState(false);

  const autoValidatedRef = useRef(false);

  useEffect(() => {
    if (!data) return;
    setCalendarName(data.calendarName || DEFAULT_CALENDAR_NAME);
    setTimeZone(data.timeZone || browserTimeZone);
    setDefaultReminderHour(data.defaultReminderHour || '09:00');
    setDefaultOffsetsMinutes(
      data.defaultOffsetsMinutes?.length ? data.defaultOffsetsMinutes : [1440]
    );
    setDefaultMethod(data.defaultMethod || 'POPUP');
    setAutoEnableOnCreate(Boolean(data.autoEnableOnCreate));
  }, [data, browserTimeZone]);

  const runValidation = () => {
    validateMutation.mutate(undefined, {
      onSuccess: result => {
        setValidationDetails(result.validation);
      },
      onError: () => {
        setValidationDetails({
          outcome: 'TRANSIENT_ERROR',
          message:
            'Não foi possível validar a conexão com o Google Calendar no momento. Tente novamente em instantes.',
          tokenRecovered: false,
          calendarRecreated: false,
          calendarNameSynced: false,
          reconciledCount: 0,
          recreatedEventsCount: 0,
          cleanedOrphanCount: 0,
          failedReconcileCount: 0,
          checkedAt: new Date().toISOString(),
        });
      },
    });
  };

  useEffect(() => {
    if (
      !data ||
      !data.configured ||
      data.status === 'DISCONNECTED' ||
      autoValidatedRef.current
    ) {
      return;
    }
    autoValidatedRef.current = true;
    runValidation();
  }, [data]);

  const timeZoneOptions = useMemo(() => {
    const set = new Set([...COMMON_TIMEZONES, browserTimeZone, timeZone]);
    return Array.from(set).filter(Boolean);
  }, [browserTimeZone, timeZone]);

  const trimmedConnectName = connectCalendarName.trim();
  const trimmedCalendarName = calendarName.trim();
  const isConnectNameInvalid =
    trimmedConnectName.length === 0 ||
    trimmedConnectName.length > MAX_CALENDAR_NAME_LENGTH;
  const isPreferencesNameInvalid =
    trimmedCalendarName.length === 0 ||
    trimmedCalendarName.length > MAX_CALENDAR_NAME_LENGTH;

  const isDirty = useMemo(() => {
    if (!data || data.status === 'DISCONNECTED') return false;
    const offsetsChanged =
      JSON.stringify(defaultOffsetsMinutes) !==
      JSON.stringify(data.defaultOffsetsMinutes);
    return (
      trimmedCalendarName !== (data.calendarName || DEFAULT_CALENDAR_NAME) ||
      timeZone !== data.timeZone ||
      defaultReminderHour !== data.defaultReminderHour ||
      defaultMethod !== data.defaultMethod ||
      autoEnableOnCreate !== data.autoEnableOnCreate ||
      offsetsChanged
    );
  }, [
    data,
    trimmedCalendarName,
    timeZone,
    defaultReminderHour,
    defaultOffsetsMinutes,
    defaultMethod,
    autoEnableOnCreate,
  ]);

  const handleConnect = async (requestedName?: string) => {
    const finalName = (requestedName ?? connectCalendarName).trim();
    if (!finalName) {
      showNotification('Informe um nome para a agenda do Google Calendar.', 'warning');
      return;
    }

    setConnecting(true);
    try {
      const { url } =
        await integrationsService.createGoogleCalendarConnectUrl(
          browserTimeZone,
          finalName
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
    if (isPreferencesNameInvalid) return;
    updatePreferences.mutate({
      calendarName: trimmedCalendarName,
      timeZone,
      defaultReminderHour,
      defaultOffsetsMinutes,
      defaultMethod,
      autoEnableOnCreate,
    });
  };

  const handleConfirmDisconnect = () => {
    disconnectMutation.mutate(undefined, {
      onSuccess: () => {
        setDisconnectOpen(false);
        setValidationDetails(null);
        autoValidatedRef.current = false;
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

  const managedCalendarName = data.calendarName || DEFAULT_CALENDAR_NAME;
  const isValidating = validateMutation.isPending;

  const statusChip =
    data.status === 'ACTIVE'
      ? { label: 'Conectado', color: 'success' as const }
      : data.status === 'REAUTH_REQUIRED'
        ? { label: 'Reconexão necessária', color: 'warning' as const }
        : { label: 'Não conectado', color: 'default' as const };

  return (
    <>
      <Card
        variant="outlined"
        sx={{ maxWidth: 760, borderRadius: 3, overflow: 'hidden' }}
      >
        <Box sx={{ height: 3 }}>
          {isValidating && <LinearProgress sx={{ height: 3 }} />}
        </Box>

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

            <Stack direction="row" spacing={1} alignItems="center">
              {isValidating && (
                <Typography variant="caption" color="text.secondary">
                  Verificando conexão...
                </Typography>
              )}
              <Chip
                label={statusChip.label}
                color={statusChip.color}
                size="small"
                sx={{ fontWeight: 600 }}
              />
            </Stack>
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
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ maxWidth: '68ch' }}
              >
                O PayTrack cria uma agenda separada exclusivamente para seus
                lembretes financeiros. Não lemos nem alteramos nenhum outro
                compromisso do seu calendário pessoal.
              </Typography>

              <TextField
                label="Nome da agenda no Google Calendar"
                size="small"
                value={connectCalendarName}
                onChange={e => setConnectCalendarName(e.target.value)}
                error={isConnectNameInvalid}
                helperText={
                  trimmedConnectName.length === 0
                    ? 'Informe um nome para a agenda.'
                    : trimmedConnectName.length > MAX_CALENDAR_NAME_LENGTH
                      ? `Máximo de ${MAX_CALENDAR_NAME_LENGTH} caracteres.`
                      : 'Você pode manter o nome sugerido ou personalizar agora e alterar depois.'
                }
                inputProps={{ maxLength: MAX_CALENDAR_NAME_LENGTH }}
                sx={{ maxWidth: 420 }}
              />

              <Box>
                <Button
                  variant="contained"
                  startIcon={<EventAvailableIcon />}
                  onClick={() => handleConnect(connectCalendarName)}
                  disabled={connecting || isConnectNameInvalid}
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
                      onClick={() => handleConnect(managedCalendarName)}
                      disabled={connecting}
                    >
                      Reconectar Google Calendar
                    </Button>
                  }
                >
                  {validationDetails?.outcome === 'REAUTH_REQUIRED' &&
                  validationDetails.message
                    ? validationDetails.message
                    : data.lastError ||
                      'A autorização do Google Calendar expirou ou foi revogada e não pôde ser restaurada automaticamente. Reconecte para retomar a sincronização.'}
                </Alert>
              )}

              {data.status !== 'REAUTH_REQUIRED' &&
                validationDetails?.outcome === 'TRANSIENT_ERROR' && (
                  <Alert
                    severity="warning"
                    action={
                      <Button
                        color="inherit"
                        size="small"
                        onClick={runValidation}
                        disabled={isValidating}
                      >
                        Tentar validar novamente
                      </Button>
                    }
                  >
                    {validationDetails.message ||
                      'Não foi possível validar a conexão com o Google Calendar no momento. Sua conexão continua ativa localmente; tente novamente em instantes.'}
                  </Alert>
                )}

              {data.status === 'ACTIVE' &&
                validationDetails?.outcome === 'RECOVERED' &&
                validationDetails.message && (
                  <Alert
                    severity={
                      validationDetails.failedReconcileCount > 0
                        ? 'warning'
                        : 'info'
                    }
                  >
                    {validationDetails.message}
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
                <Stack spacing={0.5}>
                  <Typography variant="body2" fontWeight={600}>
                    {data.googleEmail || 'Conta Google conectada'}
                  </Typography>
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    flexWrap="wrap"
                    useFlexGap
                  >
                    <Typography variant="caption" color="text.secondary">
                      Agenda gerenciada:
                    </Typography>
                    <Chip
                      icon={<VerifiedOutlinedIcon sx={{ fontSize: 15 }} />}
                      label={managedCalendarName}
                      size="small"
                      variant="outlined"
                      sx={{ fontWeight: 600 }}
                    />
                  </Stack>
                </Stack>

                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<RefreshIcon fontSize="small" />}
                    onClick={runValidation}
                    disabled={isValidating || disconnectMutation.isPending}
                  >
                    {isValidating ? 'Verificando...' : 'Verificar conexão'}
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    variant="outlined"
                    startIcon={<LinkOffIcon fontSize="small" />}
                    onClick={() => setDisconnectOpen(true)}
                    disabled={disconnectMutation.isPending || isValidating}
                  >
                    Desconectar
                  </Button>
                </Stack>
              </Stack>

              <form onSubmit={handleSavePreferences}>
                <Stack spacing={2.5}>
                  <Typography variant="subtitle2" fontWeight={600}>
                    Preferências padrão dos lembretes
                  </Typography>

                  <TextField
                    label="Nome da agenda"
                    size="small"
                    value={calendarName}
                    onChange={e => setCalendarName(e.target.value)}
                    error={isPreferencesNameInvalid}
                    helperText={
                      trimmedCalendarName.length === 0
                        ? 'Informe um nome para a agenda.'
                        : trimmedCalendarName.length > MAX_CALENDAR_NAME_LENGTH
                          ? `Máximo de ${MAX_CALENDAR_NAME_LENGTH} caracteres.`
                          : 'Alterações são refletidas diretamente no Google Calendar.'
                    }
                    inputProps={{ maxLength: MAX_CALENDAR_NAME_LENGTH }}
                    sx={{ maxWidth: 420 }}
                  />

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
                      disabled={
                        !isDirty ||
                        isPreferencesNameInvalid ||
                        updatePreferences.isPending
                      }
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
          <Stack spacing={1.5} sx={{ pt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              Ao desconectar, a agenda{' '}
              <strong>{managedCalendarName}</strong> e{' '}
              <strong>todos os eventos nela</strong> (futuros e histórico) serão
              excluídos da sua conta Google para evitar agendas duplicadas em
              uma futura conexão.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Você poderá reconectar quando quiser.
            </Typography>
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
            {disconnectMutation.isPending
              ? 'Desconectando...'
              : 'Desconectar e excluir agenda'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
