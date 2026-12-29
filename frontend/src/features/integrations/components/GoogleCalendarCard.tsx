import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Switch,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import SyncIcon from '@mui/icons-material/Sync';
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
import { ReminderChannelToggle } from './ReminderChannelToggle';
import { CalendarColorDot } from './CalendarColorDot';
import { GoogleCalendarColorPicker } from './GoogleCalendarColorPicker';
import { getGoogleCalendarColorLabel } from '../utils/googleCalendarColors';
import { buildFriendlyTimeZoneOptions } from '../utils/timeZoneLabels';
import { useUIStore } from '@/lib/stores/uiStore';

const DEFAULT_CALENDAR_NAME = 'PayTrack — Vencimentos';
const MAX_CALENDAR_NAME_LENGTH = 120;

export const GoogleCalendarCard: React.FC = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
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
  const [showCustomNameOnConnect, setShowCustomNameOnConnect] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [validationDetails, setValidationDetails] =
    useState<GoogleCalendarValidationDetails | null>(null);

  const [connectCalendarName, setConnectCalendarName] = useState(
    DEFAULT_CALENDAR_NAME
  );
  const [calendarName, setCalendarName] = useState(DEFAULT_CALENDAR_NAME);
  const [calendarColor, setCalendarColor] = useState<string | null>(null);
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
    setCalendarColor(data.calendarColor ?? null);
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
            'Não foi possível confirmar sua conexão com o Google agora. Tente novamente em instantes.',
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

  const timeZoneOptions = useMemo(
    () => buildFriendlyTimeZoneOptions(browserTimeZone, timeZone),
    [browserTimeZone, timeZone]
  );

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
      calendarColor !== (data.calendarColor ?? null) ||
      timeZone !== data.timeZone ||
      defaultReminderHour !== data.defaultReminderHour ||
      defaultMethod !== data.defaultMethod ||
      autoEnableOnCreate !== data.autoEnableOnCreate ||
      offsetsChanged
    );
  }, [
    data,
    trimmedCalendarName,
    calendarColor,
    timeZone,
    defaultReminderHour,
    defaultOffsetsMinutes,
    defaultMethod,
    autoEnableOnCreate,
  ]);

  const handleConnect = async (requestedName?: string) => {
    const finalName = (requestedName ?? connectCalendarName).trim();
    if (!finalName) {
      showNotification('Informe um nome para a sua agenda.', 'warning');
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
      calendarColor,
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
        setColorPickerOpen(false);
        setAdvancedOpen(false);
        setValidationDetails(null);
        autoValidatedRef.current = false;
      },
    });
  };

  if (isLoading) {
    return (
      <Card variant="outlined" sx={{ maxWidth: 720, borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
          <Stack spacing={2}>
            <Skeleton variant="text" width={220} height={32} />
            <Skeleton variant="rounded" height={84} />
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
        sx={{ maxWidth: 720 }}
        action={
          <Button color="inherit" size="small" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        }
      >
        Não foi possível carregar suas configurações do Google Calendar.
      </Alert>
    );
  }

  const managedCalendarName = data.calendarName || DEFAULT_CALENDAR_NAME;
  const activeColorLabel = getGoogleCalendarColorLabel(calendarColor);
  const isValidating = validateMutation.isPending;

  const statusChip =
    data.status === 'ACTIVE'
      ? { label: 'Conectado', color: 'success' as const }
      : data.status === 'REAUTH_REQUIRED'
        ? { label: 'Precisa reconectar', color: 'warning' as const }
        : { label: 'Não conectado', color: 'default' as const };

  return (
    <>
      <Card
        variant="outlined"
        sx={{ maxWidth: 720, borderRadius: 3 }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            spacing={1.5}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                sx={{
                  width: 42,
                  height: 42,
                  borderRadius: 2.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'primary.lighter',
                  color: 'primary.main',
                  flexShrink: 0,
                }}
              >
                <EventAvailableIcon />
              </Box>
              <Box>
                <Typography variant="h6" fontWeight={600}>
                  Google Calendar
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {data.status === 'ACTIVE'
                    ? data.googleEmail || 'Conta Google conectada'
                    : 'Avisos automáticos para seus vencimentos'}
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
              Os lembretes no Google Calendar ainda não estão disponíveis neste
              ambiente. Fale com o administrador do sistema.
            </Alert>
          )}

          {data.configured && data.status === 'DISCONNECTED' && (
            <Stack spacing={2.5}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  bgcolor: 'action.hover',
                  border: 1,
                  borderColor: 'divider',
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  fontWeight={600}
                  sx={{ display: 'block', mb: 1 }}
                >
                  Exemplo de como aparece na sua agenda
                </Typography>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <Box
                    sx={{
                      width: 36,
                      height: 36,
                      borderRadius: 2,
                      bgcolor: 'background.paper',
                      border: 1,
                      borderColor: 'divider',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'primary.main',
                      flexShrink: 0,
                    }}
                  >
                    <NotificationsActiveOutlinedIcon fontSize="small" />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      PayTrack • Aluguel (1/12) — R$ 2.500,00
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Amanhã às 09:00 • Aviso 1 dia antes
                    </Typography>
                  </Box>
                </Stack>
              </Box>

              <Stack spacing={1.25}>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <LockOutlinedIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    Criamos uma agenda separada: não lemos nem alteramos seus
                    compromissos pessoais.
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={1.25} alignItems="center">
                  <SyncIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    Quando você paga ou altera uma parcela, o lembrete atualiza
                    sozinho.
                  </Typography>
                </Stack>
              </Stack>

              <Stack spacing={1.5} alignItems={{ xs: 'stretch', sm: 'flex-start' }}>
                <Button
                  variant="contained"
                  size="large"
                  startIcon={<EventAvailableIcon />}
                  onClick={() => handleConnect(connectCalendarName)}
                  disabled={connecting || isConnectNameInvalid}
                  sx={{ minHeight: 46, px: 3, fontWeight: 600 }}
                >
                  {connecting
                    ? 'Abrindo o Google...'
                    : 'Conectar com Google'}
                </Button>

                <Button
                  size="small"
                  color="inherit"
                  onClick={() => setShowCustomNameOnConnect(prev => !prev)}
                  endIcon={
                    showCustomNameOnConnect ? (
                      <ExpandLessIcon fontSize="small" />
                    ) : (
                      <ExpandMoreIcon fontSize="small" />
                    )
                  }
                  sx={{
                    alignSelf: 'flex-start',
                    textTransform: 'none',
                    color: 'text.secondary',
                    minHeight: 36,
                  }}
                >
                  Personalizar nome da agenda
                </Button>

                <Collapse
                  in={showCustomNameOnConnect}
                  timeout={180}
                  sx={{ width: '100%' }}
                >
                  <TextField
                    fullWidth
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
                          : 'Você também pode mudar esse nome depois.'
                    }
                    inputProps={{ maxLength: MAX_CALENDAR_NAME_LENGTH }}
                    sx={{
                      maxWidth: 420,
                      '& .MuiInputBase-input': {
                        fontSize: { xs: '1rem', md: '0.875rem' },
                      },
                    }}
                  />
                </Collapse>
              </Stack>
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
                      sx={{ minHeight: 36, whiteSpace: 'nowrap' }}
                    >
                      Reconectar com Google
                    </Button>
                  }
                >
                  Sua conexão com o Google expirou. Toque em reconectar para
                  voltar a receber os lembretes.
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
                        sx={{ minHeight: 36, whiteSpace: 'nowrap' }}
                      >
                        Tentar novamente
                      </Button>
                    }
                  >
                    {validationDetails.message}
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

              <form onSubmit={handleSavePreferences}>
                <Stack spacing={2.5}>
                  <Box
                    sx={{
                      p: 1.75,
                      borderRadius: 2.5,
                      border: 1,
                      borderColor: 'divider',
                      bgcolor: 'background.default',
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.25}
                      alignItems={{ xs: 'flex-start', sm: 'center' }}
                      justifyContent="space-between"
                    >
                      <Stack
                        direction="row"
                        spacing={1.25}
                        alignItems="center"
                        sx={{ minWidth: 0 }}
                      >
                        {calendarColor ? (
                          <CalendarColorDot color={calendarColor} size={14} />
                        ) : (
                          <VerifiedOutlinedIcon
                            sx={{ fontSize: 18, color: 'text.secondary', flexShrink: 0 }}
                          />
                        )}
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            noWrap
                          >
                            {managedCalendarName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {activeColorLabel
                              ? `Etiqueta visual no PayTrack: ${activeColorLabel}`
                              : 'Etiqueta visual: Padrão do sistema'}
                          </Typography>
                        </Box>
                      </Stack>

                      <Button
                        type="button"
                        size="small"
                        variant="outlined"
                        color="inherit"
                        onClick={() => setColorPickerOpen(prev => !prev)}
                        aria-expanded={colorPickerOpen}
                        endIcon={
                          colorPickerOpen ? (
                            <ExpandLessIcon fontSize="small" />
                          ) : (
                            <ExpandMoreIcon fontSize="small" />
                          )
                        }
                        sx={{
                          textTransform: 'none',
                          minHeight: { xs: 44, sm: 34 },
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          borderColor: 'divider',
                        }}
                      >
                        {colorPickerOpen ? 'Ocultar paleta' : 'Alterar cor'}
                      </Button>
                    </Stack>

                    <Collapse in={colorPickerOpen} timeout={200} unmountOnExit>
                      <Divider sx={{ my: 1.75 }} />
                      <GoogleCalendarColorPicker
                        value={calendarColor}
                        calendarName={managedCalendarName}
                        onChange={setCalendarColor}
                        disabled={updatePreferences.isPending}
                      />
                    </Collapse>
                  </Box>

                  <Typography variant="subtitle2" fontWeight={600}>
                    Como você quer ser avisado
                  </Typography>

                  <FormControlLabel
                    sx={{
                      m: 0,
                      px: 1.5,
                      py: 1,
                      borderRadius: 2,
                      border: 1,
                      borderColor: autoEnableOnCreate
                        ? 'primary.main'
                        : 'divider',
                      bgcolor: autoEnableOnCreate
                        ? 'primary.lighter'
                        : 'transparent',
                    }}
                    control={
                      <Switch
                        checked={autoEnableOnCreate}
                        onChange={e => setAutoEnableOnCreate(e.target.checked)}
                      />
                    }
                    label={
                      <Typography variant="body2" fontWeight={500}>
                        Lembrar automaticamente ao criar novas contas
                      </Typography>
                    }
                  />

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      label="Horário do aviso"
                      type="time"
                      size="small"
                      value={defaultReminderHour}
                      onChange={e => setDefaultReminderHour(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                      helperText="Ex.: 09:00 evita alertas de madrugada"
                      sx={{
                        width: { xs: '100%', sm: 210 },
                        flexShrink: 0,
                        '& .MuiInputBase-input': {
                          fontSize: { xs: '1rem', md: '0.875rem' },
                        },
                      }}
                    />

                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <ReminderChannelToggle
                        value={defaultMethod}
                        onChange={setDefaultMethod}
                      />
                    </Box>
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

                  <Box>
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => setAdvancedOpen(prev => !prev)}
                      endIcon={
                        advancedOpen ? (
                          <ExpandLessIcon fontSize="small" />
                        ) : (
                          <ExpandMoreIcon fontSize="small" />
                        )
                      }
                      sx={{
                        textTransform: 'none',
                        color: 'text.secondary',
                        minHeight: 40,
                        px: 0.5,
                      }}
                    >
                      Opções avançadas
                    </Button>

                    <Collapse in={advancedOpen} timeout={200}>
                      <Stack
                        spacing={2}
                        sx={{
                          mt: 1.5,
                          p: 2,
                          borderRadius: 2,
                          border: 1,
                          borderColor: 'divider',
                          bgcolor: 'background.default',
                        }}
                      >
                        <TextField
                          fullWidth
                          label="Nome da agenda"
                          size="small"
                          value={calendarName}
                          onChange={e => setCalendarName(e.target.value)}
                          error={isPreferencesNameInvalid}
                          helperText={
                            trimmedCalendarName.length === 0
                              ? 'Informe um nome para a agenda.'
                              : trimmedCalendarName.length >
                                  MAX_CALENDAR_NAME_LENGTH
                                ? `Máximo de ${MAX_CALENDAR_NAME_LENGTH} caracteres.`
                                : 'O novo nome também é atualizado no Google Calendar.'
                          }
                          inputProps={{ maxLength: MAX_CALENDAR_NAME_LENGTH }}
                          sx={{
                            '& .MuiInputBase-input': {
                              fontSize: { xs: '1rem', md: '0.875rem' },
                            },
                          }}
                        />

                        <FormControl fullWidth size="small">
                          <InputLabel id="google-calendar-timezone-label">
                            Fuso horário
                          </InputLabel>
                          <Select
                            labelId="google-calendar-timezone-label"
                            label="Fuso horário"
                            value={timeZone}
                            onChange={e => setTimeZone(e.target.value)}
                            sx={{
                              '& .MuiSelect-select': {
                                fontSize: { xs: '1rem', md: '0.875rem' },
                              },
                            }}
                          >
                            {timeZoneOptions.map(option => (
                              <MenuItem key={option.value} value={option.value}>
                                {option.label}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>

                        <Divider />

                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          spacing={1}
                        >
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<RefreshIcon fontSize="small" />}
                            onClick={runValidation}
                            disabled={
                              isValidating || disconnectMutation.isPending
                            }
                            sx={{ minHeight: 44 }}
                          >
                            {isValidating
                              ? 'Verificando...'
                              : 'Verificar conexão agora'}
                          </Button>
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            startIcon={<LinkOffIcon fontSize="small" />}
                            onClick={() => setDisconnectOpen(true)}
                            disabled={
                              disconnectMutation.isPending || isValidating
                            }
                            sx={{ minHeight: 44 }}
                          >
                            Desconectar Google Calendar
                          </Button>
                        </Stack>
                      </Stack>
                    </Collapse>
                  </Box>

                  <Box>
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={
                        !isDirty ||
                        isPreferencesNameInvalid ||
                        updatePreferences.isPending
                      }
                      sx={{
                        minHeight: { xs: 44, md: 40 },
                        width: { xs: '100%', sm: 'auto' },
                        fontWeight: 600,
                      }}
                    >
                      {updatePreferences.isPending
                        ? 'Salvando...'
                        : 'Salvar alterações'}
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
        fullScreen={isMobile}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 2,
          },
        }}
      >
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: 1,
            borderColor: 'divider',
            py: 1.5,
            pr: 1,
          }}
        >
          <Typography variant="h6" component="span" fontWeight={600}>
            Desconectar Google Calendar
          </Typography>
          <IconButton
            aria-label="Fechar"
            onClick={() => setDisconnectOpen(false)}
            disabled={disconnectMutation.isPending}
            sx={{ minWidth: 44, minHeight: 44 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 2.5 }}>
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              Ao desconectar, a agenda{' '}
              <strong>{managedCalendarName}</strong> e{' '}
              <strong>todos os eventos nela</strong> (futuros e histórico) serão
              excluídos da sua conta Google para evitar agendas duplicadas caso
              você reconecte depois.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Suas contas e pagamentos no PayTrack continuam intactos.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions
          sx={{
            px: 2.5,
            py: 1.5,
            borderTop: 1,
            borderColor: 'divider',
            paddingBottom: isMobile
              ? 'calc(12px + env(safe-area-inset-bottom))'
              : 1.5,
            flexDirection: { xs: 'column-reverse', sm: 'row' },
            gap: 1,
          }}
        >
          <Button
            onClick={() => setDisconnectOpen(false)}
            disabled={disconnectMutation.isPending}
            fullWidth={isMobile}
            sx={{ minHeight: 44 }}
          >
            Cancelar
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={handleConfirmDisconnect}
            disabled={disconnectMutation.isPending}
            fullWidth={isMobile}
            sx={{ minHeight: 44, fontWeight: 600 }}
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
