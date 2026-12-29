import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { format } from 'date-fns';
import type { Customer } from '@/features/receivables/types';
import {
  useAvailableSlots,
  useNextAvailableSlots,
} from '../hooks/useAppointments';
import { groupNextSlotsByDate } from '../utils/nextSlots';
import type {
  Appointment,
  CreateAppointmentPayload,
  UpdateAppointmentPayload,
} from '../types';

interface AppointmentFormDialogProps {
  open: boolean;
  appointment?: Appointment | null;
  rescheduleSource?: Appointment | null;
  initialDate?: string;
  initialStartTime?: string;
  initialDurationMinutes?: number;
  defaultDurationMinutes?: number;
  customers: Customer[];
  isSubmitting: boolean;
  outsideAvailabilityWarning?: string | null;
  errorMessage?: string | null;
  onClearWarnings?: () => void;
  onSubmit: (
    payload: CreateAppointmentPayload | UpdateAppointmentPayload,
    isEditing: boolean
  ) => void;
  onClose: () => void;
}

const MIN_DURATION_MINUTES = 5;
const MAX_DURATION_MINUTES = 480;
const DURATION_DEBOUNCE_MS = 300;
const MAX_DAY_MINUTES = 23 * 60 + 59;

const DURATION_PRESETS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 45, label: '45 min' },
  { minutes: 60, label: '1h' },
  { minutes: 90, label: '1h30' },
  { minutes: 120, label: '2h' },
];

function toLocalDateInput(iso?: string): string {
  if (!iso) return format(new Date(), 'yyyy-MM-dd');
  return format(new Date(iso), 'yyyy-MM-dd');
}

function toLocalTimeInput(iso?: string): string {
  if (!iso) return '09:00';
  return format(new Date(iso), 'HH:mm');
}

function parseTimeToMinutes(hhmm: string): number | null {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return null;
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(MAX_DAY_MINUTES, totalMinutes));
  const hours = String(Math.floor(clamped / 60)).padStart(2, '0');
  const minutes = String(clamped % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function computeEndTime(startTime: string, durationMinutes: number): string {
  const startMinutes = parseTimeToMinutes(startTime);
  if (startMinutes === null) return '10:00';
  return formatMinutesToTime(startMinutes + durationMinutes);
}

function parseDurationInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

function isValidDuration(value: number | null): value is number {
  return (
    value !== null &&
    value >= MIN_DURATION_MINUTES &&
    value <= MAX_DURATION_MINUTES
  );
}

export function AppointmentFormDialog({
  open,
  appointment = null,
  rescheduleSource = null,
  initialDate,
  initialStartTime,
  initialDurationMinutes,
  defaultDurationMinutes = 60,
  customers,
  isSubmitting,
  outsideAvailabilityWarning = null,
  errorMessage = null,
  onClearWarnings,
  onSubmit,
  onClose,
}: Readonly<AppointmentFormDialogProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isEditing = Boolean(appointment);
  const isReschedulingAsNew = !isEditing && Boolean(rescheduleSource);
  const showRescheduleNextSlots = isEditing || isReschedulingAsNew;

  const [customerId, setCustomerId] = useState('');
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState(() =>
    computeEndTime('09:00', defaultDurationMinutes)
  );
  const [durationInput, setDurationInput] = useState(() =>
    String(defaultDurationMinutes)
  );
  const [debouncedDurationMinutes, setDebouncedDurationMinutes] = useState(
    defaultDurationMinutes
  );
  const [notes, setNotes] = useState('');
  const [allowOutsideAvailability, setAllowOutsideAvailability] =
    useState(false);
  const [nextSlotsExpanded, setNextSlotsExpanded] = useState(false);
  const feedbackAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!outsideAvailabilityWarning && !errorMessage) return;
    feedbackAnchorRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, [outsideAvailabilityWarning, errorMessage]);

  useEffect(() => {
    if (!open) return;
    onClearWarnings?.();
    setNextSlotsExpanded(false);

    if (appointment) {
      const start = new Date(appointment.startsAt);
      const end = new Date(appointment.endsAt);
      const diffMin = Math.max(
        MIN_DURATION_MINUTES,
        Math.round((end.getTime() - start.getTime()) / 60_000)
      );
      const localStart = toLocalTimeInput(appointment.startsAt);
      const localEnd = toLocalTimeInput(appointment.endsAt);
      setCustomerId(appointment.customerId);
      setDate(toLocalDateInput(appointment.startsAt));
      setStartTime(localStart);
      setEndTime(localEnd);
      setDurationInput(String(diffMin));
      setDebouncedDurationMinutes(
        Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, diffMin))
      );
      setNotes(appointment.notes ?? '');
      setAllowOutsideAvailability(appointment.isOverbook);
    } else if (rescheduleSource) {
      const start = new Date(rescheduleSource.startsAt);
      const end = new Date(rescheduleSource.endsAt);
      const diffMin = Math.max(
        MIN_DURATION_MINUTES,
        Math.round((end.getTime() - start.getTime()) / 60_000)
      );
      const nextStart =
        initialStartTime || toLocalTimeInput(rescheduleSource.startsAt);
      setCustomerId(rescheduleSource.customerId);
      setDate(initialDate || format(new Date(), 'yyyy-MM-dd'));
      setStartTime(nextStart);
      setEndTime(computeEndTime(nextStart, diffMin));
      setDurationInput(String(diffMin));
      setDebouncedDurationMinutes(
        Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, diffMin))
      );
      setNotes(rescheduleSource.notes ?? '');
      setAllowOutsideAvailability(false);
    } else {
      const nextStart = initialStartTime || '09:00';
      const clampedDefault = Math.min(
        MAX_DURATION_MINUTES,
        Math.max(
          MIN_DURATION_MINUTES,
          initialDurationMinutes ?? defaultDurationMinutes
        )
      );
      setCustomerId('');
      setDate(initialDate || format(new Date(), 'yyyy-MM-dd'));
      setStartTime(nextStart);
      setEndTime(computeEndTime(nextStart, clampedDefault));
      setDurationInput(String(clampedDefault));
      setDebouncedDurationMinutes(clampedDefault);
      setNotes('');
      setAllowOutsideAvailability(false);
    }
  }, [
    open,
    appointment,
    rescheduleSource,
    initialDate,
    initialStartTime,
    initialDurationMinutes,
    defaultDurationMinutes,
  ]);

  const parsedDuration = useMemo(
    () => parseDurationInput(durationInput),
    [durationInput]
  );

  useEffect(() => {
    if (!isValidDuration(parsedDuration)) return;
    if (parsedDuration === debouncedDurationMinutes) return;

    const timer = window.setTimeout(() => {
      setDebouncedDurationMinutes(parsedDuration);
    }, DURATION_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [parsedDuration, debouncedDurationMinutes]);

  const { data: availability, isLoading: loadingSlots } = useAvailableSlots(
    { date, durationMinutes: debouncedDurationMinutes },
    open && Boolean(date) && isValidDuration(debouncedDurationMinutes)
  );

  const {
    data: nextAvailability,
    isLoading: loadingNextSlots,
    isError: nextSlotsError,
    refetch: refetchNextSlots,
  } = useNextAvailableSlots(
    {
      durationMinutes: debouncedDurationMinutes,
      limit: 5,
      horizonDays: 60,
      excludeAppointmentId: isEditing ? appointment?.id : undefined,
    },
    open &&
      showRescheduleNextSlots &&
      nextSlotsExpanded &&
      isValidDuration(debouncedDurationMinutes)
  );

  const groupedNextSlots = useMemo(
    () => groupNextSlotsByDate(nextAvailability?.slots ?? []),
    [nextAvailability?.slots]
  );

  const selectedCustomer = useMemo(
    () => customers.find(c => c.id === customerId) ?? null,
    [customers, customerId]
  );

  const startMinutes = useMemo(() => parseTimeToMinutes(startTime), [startTime]);
  const endMinutes = useMemo(() => parseTimeToMinutes(endTime), [endTime]);

  const durationError = useMemo(() => {
    if (parsedDuration === null) {
      return 'Informe a duração em minutos';
    }
    if (
      parsedDuration < MIN_DURATION_MINUTES ||
      parsedDuration > MAX_DURATION_MINUTES
    ) {
      return `A duração deve ficar entre ${MIN_DURATION_MINUTES} e ${MAX_DURATION_MINUTES} minutos`;
    }
    return null;
  }, [parsedDuration]);

  const endTimeError = useMemo(() => {
    if (startMinutes === null || endMinutes === null) {
      return 'Informe um horário final válido';
    }
    if (endMinutes <= startMinutes) {
      return 'O término deve ser posterior ao início';
    }
    if (
      isValidDuration(parsedDuration) &&
      startMinutes + parsedDuration > MAX_DAY_MINUTES
    ) {
      return 'O horário final ultrapassa 23:59 do mesmo dia';
    }
    return null;
  }, [startMinutes, endMinutes, parsedDuration]);

  const selectedStartDate = useMemo(() => {
    if (!date || !startTime) return null;
    const candidate = new Date(`${date}T${startTime}:00`);
    return Number.isNaN(candidate.getTime()) ? null : candidate;
  }, [date, startTime]);

  const showPastTimeWarning = useMemo(() => {
    if (!selectedStartDate) return false;
    if (selectedStartDate.getTime() >= Date.now()) return false;
    if (isEditing && appointment) {
      return (
        selectedStartDate.getTime() !==
        new Date(appointment.startsAt).getTime()
      );
    }
    return true;
  }, [selectedStartDate, isEditing, appointment]);

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    if (isValidDuration(parsedDuration)) {
      setEndTime(computeEndTime(nextStart, parsedDuration));
    }
    setAllowOutsideAvailability(false);
    onClearWarnings?.();
  };

  const handleDurationInputChange = (rawValue: string) => {
    setDurationInput(rawValue);
    const parsed = parseDurationInput(rawValue);
    if (isValidDuration(parsed)) {
      setEndTime(computeEndTime(startTime, parsed));
    }
    setAllowOutsideAvailability(false);
    onClearWarnings?.();
  };

  const handlePresetSelect = (minutes: number) => {
    setDurationInput(String(minutes));
    setDebouncedDurationMinutes(minutes);
    setEndTime(computeEndTime(startTime, minutes));
    setAllowOutsideAvailability(false);
    onClearWarnings?.();
  };

  const handleEndTimeChange = (nextEnd: string) => {
    setEndTime(nextEnd);
    const nextEndMinutes = parseTimeToMinutes(nextEnd);
    if (
      startMinutes !== null &&
      nextEndMinutes !== null &&
      nextEndMinutes > startMinutes
    ) {
      setDurationInput(String(nextEndMinutes - startMinutes));
    }
    setAllowOutsideAvailability(false);
    onClearWarnings?.();
  };

  const handleSlotPick = (slotStartsAt: string) => {
    const picked = new Date(slotStartsAt);
    const nextStart = format(picked, 'HH:mm');
    setStartTime(nextStart);
    const activeDuration = isValidDuration(parsedDuration)
      ? parsedDuration
      : debouncedDurationMinutes;
    setEndTime(computeEndTime(nextStart, activeDuration));
    setAllowOutsideAvailability(false);
    onClearWarnings?.();
  };

  const handleNextSlotPick = (slotDate: string, slotStartsAt: string) => {
    const picked = new Date(slotStartsAt);
    const nextStart = format(picked, 'HH:mm');
    setDate(slotDate);
    setStartTime(nextStart);
    const activeDuration = isValidDuration(parsedDuration)
      ? parsedDuration
      : debouncedDurationMinutes;
    setEndTime(computeEndTime(nextStart, activeDuration));
    setAllowOutsideAvailability(false);
    onClearWarnings?.();
  };

  const canSubmit =
    !isSubmitting &&
    Boolean(customerId) &&
    Boolean(date) &&
    Boolean(startTime) &&
    !durationError &&
    !endTimeError &&
    isValidDuration(parsedDuration);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedStartDate || !isValidDuration(parsedDuration)) {
      return;
    }

    const endsAtDate = new Date(
      selectedStartDate.getTime() + parsedDuration * 60_000
    );

    const payload: CreateAppointmentPayload = {
      customerId,
      startsAt: selectedStartDate.toISOString(),
      endsAt: endsAtDate.toISOString(),
      notes: notes.trim() || undefined,
      allowOutsideAvailability,
    };

    onSubmit(payload, isEditing);
  };

  const mobileInputSx = isMobile
    ? { '& input, & textarea, & .MuiSelect-select': { fontSize: '16px' } }
    : undefined;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={isMobile}
      fullWidth
      maxWidth="sm"
      PaperProps={{
        sx: isMobile ? { borderRadius: 0 } : undefined,
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider',
          py: 1.5,
        }}
      >
        <Typography variant="h6" component="span" fontWeight={600}>
          {isEditing
            ? 'Editar agendamento'
            : isReschedulingAsNew
              ? 'Remarcar em novo horário'
              : 'Novo agendamento'}
        </Typography>
        <IconButton onClick={onClose} aria-label="Fechar" size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <form
        onSubmit={handleFormSubmit}
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
        }}
      >
        <DialogContent
          sx={{
            flex: 1,
            overflowY: 'auto',
            pt: '20px !important',
          }}
        >
          <Stack spacing={2.5}>
            {isReschedulingAsNew && rescheduleSource && (
              <Alert severity="info">
                O registro anterior de{' '}
                <strong>
                  {format(new Date(rescheduleSource.startsAt), "dd/MM 'às' HH:mm")}
                </strong>{' '}
                permanecerá preservado no histórico da agenda e um novo
                agendamento será criado no horário escolhido.
              </Alert>
            )}

            <Autocomplete
              size="small"
              options={customers}
              getOptionLabel={option => option.name}
              value={selectedCustomer}
              onChange={(_, value) => setCustomerId(value?.id ?? '')}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderInput={params => (
                <TextField
                  {...params}
                  label="Cliente"
                  placeholder="Selecione um cliente cadastrado"
                  required
                  fullWidth
                  sx={mobileInputSx}
                />
              )}
              noOptionsText="Nenhum cliente encontrado"
            />

            {showRescheduleNextSlots && (
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                  justifyContent="space-between"
                  spacing={1}
                >
                  <Box>
                    <Typography
                      variant="caption"
                      fontWeight={600}
                      color="text.primary"
                      sx={{ display: 'block' }}
                    >
                      Remarcação rápida
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Encontre os próximos horários livres para{' '}
                      {debouncedDurationMinutes} min
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant={nextSlotsExpanded ? 'text' : 'outlined'}
                    startIcon={<EventAvailableIcon fontSize="small" />}
                    onClick={() => {
                      if (nextSlotsExpanded) {
                        refetchNextSlots();
                      } else {
                        setNextSlotsExpanded(true);
                      }
                    }}
                    disabled={!isValidDuration(debouncedDurationMinutes)}
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    {nextSlotsExpanded
                      ? 'Atualizar horários'
                      : 'Buscar próximos horários'}
                  </Button>
                </Stack>

                {nextSlotsExpanded && (
                  <Box sx={{ mt: 1.5 }}>
                    {loadingNextSlots ? (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <CircularProgress size={16} />
                        <Typography variant="body2" color="text.secondary">
                          Buscando próximos horários livres...
                        </Typography>
                      </Stack>
                    ) : nextSlotsError ? (
                      <Alert severity="error">
                        Não foi possível consultar os próximos horários livres.
                      </Alert>
                    ) : groupedNextSlots.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">
                        Nenhum horário livre encontrado nos próximos{' '}
                        {nextAvailability?.horizonDays ?? 60} dias para esta
                        duração.
                      </Typography>
                    ) : (
                      <Stack spacing={1.25}>
                        {groupedNextSlots.map(group => (
                          <Box key={group.date}>
                            <Typography
                              variant="caption"
                              fontWeight={600}
                              color="text.secondary"
                              sx={{ display: 'block', mb: 0.5 }}
                            >
                              {group.label}
                            </Typography>
                            <Box
                              sx={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 0.75,
                              }}
                            >
                              {group.slots.map(slot => {
                                const timeLabel = format(
                                  new Date(slot.startsAt),
                                  'HH:mm'
                                );
                                const isSelected =
                                  slot.date === date && timeLabel === startTime;
                                return (
                                  <Chip
                                    key={slot.startsAt}
                                    label={timeLabel}
                                    size="small"
                                    color={isSelected ? 'primary' : 'default'}
                                    variant={isSelected ? 'filled' : 'outlined'}
                                    onClick={() =>
                                      handleNextSlotPick(
                                        slot.date,
                                        slot.startsAt
                                      )
                                    }
                                    sx={{
                                      fontVariantNumeric: 'tabular-nums',
                                      minHeight: isMobile ? 36 : 26,
                                    }}
                                  />
                                );
                              })}
                            </Box>
                          </Box>
                        ))}
                      </Stack>
                    )}
                  </Box>
                )}
              </Box>
            )}

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2,
                alignItems: 'start',
              }}
            >
              <TextField
                size="small"
                label="Data"
                type="date"
                value={date}
                onChange={e => {
                  setDate(e.target.value);
                  setAllowOutsideAvailability(false);
                  onClearWarnings?.();
                }}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
                sx={mobileInputSx}
              />

              <TextField
                size="small"
                label="Duração (min)"
                type="number"
                value={durationInput}
                onChange={e => handleDurationInputChange(e.target.value)}
                error={Boolean(durationError)}
                helperText={durationError ?? 'Entre 5 e 480 minutos'}
                inputProps={{
                  min: MIN_DURATION_MINUTES,
                  max: MAX_DURATION_MINUTES,
                  step: 5,
                  inputMode: 'numeric',
                }}
                required
                fullWidth
                sx={mobileInputSx}
              />
            </Box>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={600}
                sx={{ display: 'block', mb: 0.75 }}
              >
                Atalhos de duração
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                {DURATION_PRESETS.map(preset => {
                  const isSelected = parsedDuration === preset.minutes;
                  return (
                    <Chip
                      key={preset.minutes}
                      label={preset.label}
                      size="small"
                      color={isSelected ? 'primary' : 'default'}
                      variant={isSelected ? 'filled' : 'outlined'}
                      onClick={() => handlePresetSelect(preset.minutes)}
                    />
                  );
                })}
              </Box>
            </Box>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={600}
                sx={{ display: 'block', mb: 1 }}
              >
                Horários disponíveis em {date.split('-').reverse().join('/')}
              </Typography>

              {loadingSlots ? (
                <Stack direction="row" spacing={1} alignItems="center">
                  <CircularProgress size={16} />
                  <Typography variant="body2" color="text.secondary">
                    Calculando horários livres...
                  </Typography>
                </Stack>
              ) : availability && availability.slots.length > 0 ? (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {availability.slots.map(slot => {
                    const label = format(new Date(slot.startsAt), 'HH:mm');
                    const isSelected = label === startTime;
                    return (
                      <Chip
                        key={slot.startsAt}
                        label={label}
                        size="small"
                        color={isSelected ? 'primary' : 'default'}
                        variant={isSelected ? 'filled' : 'outlined'}
                        onClick={() => handleSlotPick(slot.startsAt)}
                      />
                    );
                  })}
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Nenhum horário livre dentro do expediente para esta data. Você
                  pode informar um horário manualmente e confirmar como encaixe.
                </Typography>
              )}
            </Box>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 2,
                alignItems: 'start',
              }}
            >
              <TextField
                size="small"
                label="Início"
                type="time"
                value={startTime}
                onChange={e => handleStartTimeChange(e.target.value)}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
                sx={mobileInputSx}
              />
              <TextField
                size="small"
                label="Término"
                type="time"
                value={endTime}
                onChange={e => handleEndTimeChange(e.target.value)}
                error={Boolean(endTimeError)}
                helperText={endTimeError ?? undefined}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
                sx={mobileInputSx}
              />
            </Box>

            {showPastTimeWarning && selectedStartDate && (
              <Alert severity="warning" icon={<WarningAmberIcon />}>
                <Typography variant="body2" fontWeight={600} gutterBottom>
                  Horário anterior ao momento atual
                </Typography>
                <Typography variant="body2">
                  Este agendamento está sendo definido para{' '}
                  <strong>
                    {format(selectedStartDate, "dd/MM 'às' HH:mm")}
                  </strong>
                  , que já passou. Você pode continuar normalmente para
                  registrar um atendimento retroativo.
                </Typography>
              </Alert>
            )}

            <TextField
              label="Observações"
              placeholder="Ex.: Avaliação inicial, retorno mensal..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
              multiline
              minRows={2}
              fullWidth
              sx={mobileInputSx}
            />

            <Box ref={feedbackAnchorRef}>
              {errorMessage && (
                <Alert severity="error" sx={{ mb: outsideAvailabilityWarning ? 1.5 : 0 }}>
                  {errorMessage}
                </Alert>
              )}

              {outsideAvailabilityWarning && (
                <Alert severity="warning" icon={<WarningAmberIcon />}>
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    Confirmação de encaixe necessária
                  </Typography>
                  <Typography variant="body2" gutterBottom>
                    {outsideAvailabilityWarning}
                  </Typography>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={allowOutsideAvailability}
                        onChange={(_, checked) =>
                          setAllowOutsideAvailability(checked)
                        }
                        size="small"
                      />
                    }
                    label="Confirmar como encaixe fora da disponibilidade"
                  />
                </Alert>
              )}
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{
            px: 3,
            py: 2,
            borderTop: '1px solid',
            borderColor: 'divider',
            pb: isMobile ? 'calc(16px + env(safe-area-inset-bottom))' : 2,
          }}
        >
          <Button onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={!canSubmit}>
            {isSubmitting
              ? 'Salvando...'
              : outsideAvailabilityWarning && allowOutsideAvailability
                ? 'Confirmar encaixe'
                : isEditing
                  ? 'Salvar alterações'
                  : isReschedulingAsNew
                    ? 'Criar novo agendamento'
                    : 'Agendar'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
