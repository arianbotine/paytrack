import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Popover,
  Skeleton,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import RefreshIcon from '@mui/icons-material/Refresh';
import RemoveIcon from '@mui/icons-material/Remove';
import { format } from 'date-fns';
import { useNextAvailableSlots } from '../hooks/useAppointments';
import { groupNextSlotsByDate } from '../utils/nextSlots';
import type { NextAvailableSlot } from '../types';

const MIN_DURATION_MINUTES = 5;
const MAX_DURATION_MINUTES = 480;
const DURATION_DEBOUNCE_MS = 300;

const DURATION_PRESETS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 45, label: '45 min' },
  { minutes: 60, label: '1h' },
  { minutes: 90, label: '1h30' },
  { minutes: 120, label: '2h' },
];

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

interface NextAvailableSlotsPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  hasRulesConfigured: boolean;
  defaultDurationMinutes: number;
  onSelectSlot: (
    date: string,
    startTime: string,
    durationMinutes: number
  ) => void;
  onOpenAvailability: () => void;
  onClose: () => void;
}

/**
 * Overlay responsivo que lista os próximos horários livres da organização
 * permitindo ajustar a duração antes de abrir o cadastro já pré-preenchido.
 */
export function NextAvailableSlotsPopover({
  open,
  anchorEl,
  hasRulesConfigured,
  defaultDurationMinutes,
  onSelectSlot,
  onOpenAvailability,
  onClose,
}: Readonly<NextAvailableSlotsPopoverProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const clampedDefault = Math.min(
    MAX_DURATION_MINUTES,
    Math.max(MIN_DURATION_MINUTES, defaultDurationMinutes)
  );
  const [durationInput, setDurationInput] = useState(() =>
    String(clampedDefault)
  );
  const [debouncedDuration, setDebouncedDuration] = useState(clampedDefault);

  useEffect(() => {
    if (!open) return;
    setDurationInput(String(clampedDefault));
    setDebouncedDuration(clampedDefault);
  }, [open, clampedDefault]);

  const parsedDuration = useMemo(
    () => parseDurationInput(durationInput),
    [durationInput]
  );

  useEffect(() => {
    if (!isValidDuration(parsedDuration)) return;
    if (parsedDuration === debouncedDuration) return;
    const timer = window.setTimeout(() => {
      setDebouncedDuration(parsedDuration);
    }, DURATION_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [parsedDuration, debouncedDuration]);

  const durationError = useMemo(() => {
    if (parsedDuration === null) {
      return 'Informe a duração em minutos';
    }
    if (
      parsedDuration < MIN_DURATION_MINUTES ||
      parsedDuration > MAX_DURATION_MINUTES
    ) {
      return `Entre ${MIN_DURATION_MINUTES} e ${MAX_DURATION_MINUTES} min`;
    }
    return null;
  }, [parsedDuration]);

  const { data, isLoading, isFetching, isError, refetch } =
    useNextAvailableSlots(
      {
        durationMinutes: debouncedDuration,
        limit: 5,
        horizonDays: 60,
      },
      open && hasRulesConfigured && isValidDuration(debouncedDuration)
    );

  const groupedSlots = useMemo(
    () => groupNextSlotsByDate(data?.slots ?? []),
    [data?.slots]
  );

  const handlePresetSelect = (minutes: number) => {
    setDurationInput(String(minutes));
    setDebouncedDuration(minutes);
  };

  const handleStepDuration = (delta: number) => {
    const base = isValidDuration(parsedDuration)
      ? parsedDuration
      : debouncedDuration;
    const next = Math.min(
      MAX_DURATION_MINUTES,
      Math.max(MIN_DURATION_MINUTES, base + delta)
    );
    setDurationInput(String(next));
    setDebouncedDuration(next);
  };

  const handleDurationTextChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 3);
    setDurationInput(digitsOnly);
  };

  const handlePickSlot = (slot: NextAvailableSlot) => {
    const startTime = format(new Date(slot.startsAt), 'HH:mm');
    const chosenDuration = isValidDuration(parsedDuration)
      ? parsedDuration
      : debouncedDuration;
    onSelectSlot(slot.date, startTime, chosenDuration);
    onClose();
  };

  const content = (
    <Box sx={{ p: 2 }}>
      {!hasRulesConfigured ? (
        <Stack spacing={1.5}>
          <Typography variant="body2" color="text.secondary">
            Nenhum horário de atendimento configurado ainda. Defina o expediente
            semanal para encontrar o próximo horário livre automaticamente.
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => {
              onClose();
              onOpenAvailability();
            }}
          >
            Configurar expediente
          </Button>
        </Stack>
      ) : (
        <>
          <Stack spacing={1} sx={{ mb: 1.75 }}>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              spacing={1.25}
            >
              <Typography
                variant="caption"
                fontWeight={600}
                color="text.primary"
              >
                Duração desejada
              </Typography>
              <Box>
                <Box
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    border: '1px solid',
                    borderColor: durationError ? 'error.main' : 'divider',
                    borderRadius: 1.5,
                    bgcolor: 'background.paper',
                    overflow: 'hidden',
                    transition: 'border-color 150ms ease',
                    '&:focus-within': {
                      borderColor: durationError
                        ? 'error.main'
                        : 'primary.main',
                    },
                  }}
                >
                  <IconButton
                    size="small"
                    aria-label="Diminuir 5 minutos"
                    disabled={
                      (parsedDuration ?? debouncedDuration) <=
                      MIN_DURATION_MINUTES
                    }
                    onClick={() => handleStepDuration(-5)}
                    sx={{
                      borderRadius: 0,
                      width: isMobile ? 34 : 28,
                      height: isMobile ? 34 : 28,
                      borderRight: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <RemoveIcon sx={{ fontSize: 15 }} />
                  </IconButton>

                  <TextField
                    variant="standard"
                    value={durationInput}
                    onChange={e => handleDurationTextChange(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        handleStepDuration(5);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        handleStepDuration(-5);
                      }
                    }}
                    placeholder="min"
                    inputProps={{
                      inputMode: 'numeric',
                      pattern: '[0-9]*',
                      'aria-label': 'Duração em minutos',
                    }}
                    InputProps={{
                      disableUnderline: true,
                      endAdornment: (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{
                            pl: 0.25,
                            pr: 0.75,
                            userSelect: 'none',
                            fontSize: '0.72rem',
                          }}
                        >
                          min
                        </Typography>
                      ),
                    }}
                    sx={{
                      width: isMobile ? 74 : 68,
                      '& input': {
                        py: 0.4,
                        pl: 0.75,
                        fontSize: isMobile ? '16px' : '0.85rem',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        textAlign: 'right',
                      },
                    }}
                  />

                  <IconButton
                    size="small"
                    aria-label="Aumentar 5 minutos"
                    disabled={
                      (parsedDuration ?? debouncedDuration) >=
                      MAX_DURATION_MINUTES
                    }
                    onClick={() => handleStepDuration(5)}
                    sx={{
                      borderRadius: 0,
                      width: isMobile ? 34 : 28,
                      height: isMobile ? 34 : 28,
                      borderLeft: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <AddIcon sx={{ fontSize: 15 }} />
                  </IconButton>
                </Box>
                {durationError && (
                  <Typography
                    variant="caption"
                    color="error"
                    sx={{
                      display: 'block',
                      textAlign: 'right',
                      mt: 0.25,
                      fontSize: '0.7rem',
                    }}
                  >
                    {durationError}
                  </Typography>
                )}
              </Box>
            </Stack>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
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
                    sx={{
                      minHeight: isMobile ? 32 : 24,
                      fontSize: '0.72rem',
                    }}
                  />
                );
              })}
            </Box>
          </Stack>

          <Divider sx={{ mb: 1.5 }} />

          {isLoading ? (
            <Stack spacing={1.25}>
              <Skeleton variant="rounded" height={20} width="55%" />
              <Stack direction="row" spacing={1}>
                <Skeleton variant="rounded" height={34} width={76} />
                <Skeleton variant="rounded" height={34} width={76} />
                <Skeleton variant="rounded" height={34} width={76} />
              </Stack>
              <Skeleton variant="rounded" height={20} width="48%" />
              <Stack direction="row" spacing={1}>
                <Skeleton variant="rounded" height={34} width={76} />
                <Skeleton variant="rounded" height={34} width={76} />
              </Stack>
            </Stack>
          ) : isError ? (
            <Alert
              severity="error"
              action={
                <Button
                  color="inherit"
                  size="small"
                  startIcon={<RefreshIcon fontSize="small" />}
                  onClick={() => refetch()}
                >
                  Tentar novamente
                </Button>
              }
            >
              Não foi possível consultar os próximos horários livres.
            </Alert>
          ) : groupedSlots.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Nenhum horário livre encontrado nos próximos{' '}
              {data?.horizonDays ?? 60} dias para {debouncedDuration} min.
            </Typography>
          ) : (
            <Stack spacing={1.75}>
              {groupedSlots.map(group => (
                <Box key={group.date}>
                  <Typography
                    variant="caption"
                    fontWeight={600}
                    color="text.primary"
                    sx={{ display: 'block', mb: 0.75 }}
                  >
                    {group.label}
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                    {group.slots.map(slot => {
                      const timeLabel = format(
                        new Date(slot.startsAt),
                        'HH:mm'
                      );
                      return (
                        <Chip
                          key={slot.startsAt}
                          label={timeLabel}
                          variant="outlined"
                          color="primary"
                          clickable
                          onClick={() => handlePickSlot(slot)}
                          sx={{
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 600,
                            minHeight: isMobile ? 40 : 32,
                            minWidth: isMobile ? 76 : 64,
                            borderRadius: 1.5,
                            transition:
                              'background-color 150ms ease, color 150ms ease',
                            '&:hover': {
                              bgcolor: 'primary.main',
                              color: 'primary.contrastText',
                            },
                          }}
                        />
                      );
                    })}
                  </Box>
                </Box>
              ))}
            </Stack>
          )}

          {groupedSlots.length > 0 && (
            <>
              <Divider sx={{ my: 1.5 }} />
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                spacing={1}
              >
                <Typography variant="caption" color="text.secondary">
                  {isFetching
                    ? 'Atualizando horários...'
                    : 'Selecione um horário para iniciar o cadastro'}
                </Typography>
                {isFetching ? (
                  <CircularProgress size={16} />
                ) : (
                  <IconButton
                    size="small"
                    aria-label="Atualizar horários"
                    onClick={() => refetch()}
                  >
                    <RefreshIcon fontSize="small" />
                  </IconButton>
                )}
              </Stack>
            </>
          )}
        </>
      )}
    </Box>
  );

  const header = (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="space-between"
      spacing={1}
      sx={{
        px: 2,
        py: 1.5,
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center">
        <EventAvailableIcon fontSize="small" color="primary" />
        <Typography variant="subtitle1" component="span" fontWeight={600}>
          Próximos horários livres
        </Typography>
      </Stack>
      <IconButton size="small" onClick={onClose} aria-label="Fechar">
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  );

  if (isMobile) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        fullWidth
        maxWidth="xs"
        aria-label="Próximos horários livres"
      >
        <DialogTitle sx={{ p: 0 }}>{header}</DialogTitle>
        <DialogContent sx={{ p: 0 }}>{content}</DialogContent>
      </Dialog>
    );
  }

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{
        paper: {
          sx: {
            mt: 0.75,
            width: 360,
            maxWidth: 'calc(100vw - 24px)',
            borderRadius: 2.5,
            overflow: 'hidden',
          },
        },
      }}
    >
      {header}
      {content}
    </Popover>
  );
}
