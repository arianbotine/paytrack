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
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { addMonths, format } from 'date-fns';
import type { Customer } from '@/features/receivables/types';
import {
  useAvailableSlots,
  useNextAvailableSlots,
  usePreviewAppointmentSeries,
} from '../hooks/useAppointments';
import { groupNextSlotsByDate } from '../utils/nextSlots';
import {
  DAY_OF_WEEK_SHORT,
  describeMonthlyDateRule,
  getAppointmentParticipants,
  type Appointment,
  type AppointmentMutationScope,
  type AppointmentSeriesBillingMode,
  type AppointmentSeriesEndType,
  type AppointmentSeriesFrequency,
  type AppointmentSeriesMonthlyMode,
  type AppointmentSeriesRecurrenceSummary,
  type CreateAppointmentPayload,
  type CreateAppointmentSeriesPayload,
  type SeriesBillingInput,
  type SeriesPreviewResponse,
  type UpdateAppointmentPayload,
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
  onSubmitSeries?: (payload: CreateAppointmentSeriesPayload) => void;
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
  onSubmitSeries,
  onClose,
}: Readonly<AppointmentFormDialogProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isEditing = Boolean(appointment);
  const isReschedulingAsNew = !isEditing && Boolean(rescheduleSource);
  const showRescheduleNextSlots = isEditing || isReschedulingAsNew;
  const canToggleSeriesMode =
    !isEditing && !isReschedulingAsNew && Boolean(onSubmitSeries);

  const previewSeriesMutation = usePreviewAppointmentSeries();

  const [formMode, setFormMode] = useState<'SINGLE' | 'SERIES'>('SINGLE');
  const [editScope, setEditScope] =
    useState<AppointmentMutationScope>('SINGLE');
  const [customerIds, setCustomerIds] = useState<string[]>([]);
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

  const [seriesFrequency, setSeriesFrequency] =
    useState<AppointmentSeriesFrequency>('WEEKLY');
  const [seriesMonthlyMode, setSeriesMonthlyMode] =
    useState<AppointmentSeriesMonthlyMode>('DAY_OF_MONTH');
  const [seriesWeekdays, setSeriesWeekdays] = useState<number[]>([1, 3, 5]);
  const [seriesEndType, setSeriesEndType] =
    useState<AppointmentSeriesEndType>('OCCURRENCE_COUNT');
  const [seriesOccurrenceCount, setSeriesOccurrenceCount] = useState('12');
  const [seriesEndDate, setSeriesEndDate] = useState('');
  const [seriesSkipConflicts, setSeriesSkipConflicts] = useState(true);
  const [seriesCompensateConflicts, setSeriesCompensateConflicts] =
    useState(false);
  const [seriesAllowOverbooks, setSeriesAllowOverbooks] = useState(false);
  const [seriesPreview, setSeriesPreview] =
    useState<SeriesPreviewResponse | null>(null);
  const [seriesPreviewError, setSeriesPreviewError] = useState<string | null>(
    null
  );

  const [billingMode, setBillingMode] =
    useState<AppointmentSeriesBillingMode>('NONE');
  const [billingAmount, setBillingAmount] = useState('');
  const [billingInstallments, setBillingInstallments] = useState('1');
  const [billingFirstDueDate, setBillingFirstDueDate] = useState(() =>
    format(new Date(), 'yyyy-MM-dd')
  );
  const [billingFrequency, setBillingFrequency] =
    useState<AppointmentSeriesRecurrenceSummary['frequency']>('WEEKLY');
  const [billingRecurrenceEndType, setBillingRecurrenceEndType] = useState<
    'INDEFINITE' | 'END_OF_YEAR' | 'OCCURRENCE_COUNT'
  >('OCCURRENCE_COUNT');
  const [billingRecurrenceOccurrences, setBillingRecurrenceOccurrences] =
    useState('4');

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
    setFormMode('SINGLE');
    setEditScope('SINGLE');
    setSeriesPreview(null);
    setSeriesPreviewError(null);
    setSeriesFrequency('WEEKLY');
    setSeriesMonthlyMode('DAY_OF_MONTH');
    setSeriesSkipConflicts(true);
    setSeriesCompensateConflicts(false);
    setSeriesAllowOverbooks(false);
    setBillingMode('NONE');
    setBillingAmount('');
    setBillingInstallments('1');
    setBillingFrequency('WEEKLY');
    setBillingRecurrenceEndType('OCCURRENCE_COUNT');
    setBillingRecurrenceOccurrences('4');

    if (appointment) {
      const start = new Date(appointment.startsAt);
      const end = new Date(appointment.endsAt);
      const diffMin = Math.max(
        MIN_DURATION_MINUTES,
        Math.round((end.getTime() - start.getTime()) / 60_000)
      );
      const localStart = toLocalTimeInput(appointment.startsAt);
      const localEnd = toLocalTimeInput(appointment.endsAt);
      setCustomerIds(
        getAppointmentParticipants(appointment).map(p => p.customerId)
      );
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
      setCustomerIds(
        getAppointmentParticipants(rescheduleSource).map(p => p.customerId)
      );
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
      const defaultDateStr = initialDate || format(new Date(), 'yyyy-MM-dd');
      const weekdayOfDate = new Date(`${defaultDateStr}T12:00:00`).getDay();
      setCustomerIds([]);
      setDate(defaultDateStr);
      setBillingFirstDueDate(defaultDateStr);
      setSeriesWeekdays([weekdayOfDate]);
      setSeriesEndType('OCCURRENCE_COUNT');
      setSeriesOccurrenceCount('12');
      setSeriesEndDate('');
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

  const selectedCustomers = useMemo(
    () =>
      customerIds
        .map(id => customers.find(c => c.id === id))
        .filter((c): c is Customer => Boolean(c)),
    [customers, customerIds]
  );

  const isMultiCustomerSelection = customerIds.length > 1;

  useEffect(() => {
    if (
      isMultiCustomerSelection &&
      (billingMode === 'SINGLE_PACKAGE' ||
        billingMode === 'PERIODIC_RECURRENCE')
    ) {
      setBillingMode('NONE');
    }
  }, [isMultiCustomerSelection, billingMode]);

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
    setSeriesPreview(null);
    onClearWarnings?.();
  };

  const handleDurationInputChange = (rawValue: string) => {
    setDurationInput(rawValue);
    const parsed = parseDurationInput(rawValue);
    if (isValidDuration(parsed)) {
      setEndTime(computeEndTime(startTime, parsed));
    }
    setAllowOutsideAvailability(false);
    setSeriesPreview(null);
    onClearWarnings?.();
  };

  const handlePresetSelect = (minutes: number) => {
    setDurationInput(String(minutes));
    setDebouncedDurationMinutes(minutes);
    setEndTime(computeEndTime(startTime, minutes));
    setAllowOutsideAvailability(false);
    setSeriesPreview(null);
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
    setSeriesPreview(null);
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

  const isSeriesMode = formMode === 'SERIES' && canToggleSeriesMode;
  const parsedSeriesCount = Number(seriesOccurrenceCount);

  const seriesConflictItems = useMemo(
    () => seriesPreview?.occurrences.filter(o => o.status === 'CONFLICT') ?? [],
    [seriesPreview]
  );
  const seriesOutsideItems = useMemo(
    () =>
      seriesPreview?.occurrences.filter(
        o => o.status === 'OUTSIDE_AVAILABILITY'
      ) ?? [],
    [seriesPreview]
  );
  const seriesEffectiveCount = useMemo(() => {
    if (!seriesPreview) return 0;
    return seriesPreview.occurrences.filter(o => {
      if (o.status === 'CONFLICT') return false;
      if (o.status === 'OUTSIDE_AVAILABILITY') return seriesAllowOverbooks;
      return true;
    }).length;
  }, [seriesPreview, seriesAllowOverbooks]);

  const canPreviewSeries =
    isSeriesMode &&
    customerIds.length > 0 &&
    Boolean(date) &&
    Boolean(startTime) &&
    (seriesFrequency === 'MONTHLY' || seriesWeekdays.length > 0) &&
    !durationError &&
    !endTimeError &&
    isValidDuration(parsedDuration) &&
    (seriesEndType === 'OCCURRENCE_COUNT'
      ? Number.isInteger(parsedSeriesCount) &&
        parsedSeriesCount >= 1 &&
        parsedSeriesCount <= 100
      : Boolean(seriesEndDate));

  const monthlyRuleLabels = useMemo(() => describeMonthlyDateRule(date), [date]);

  const runSeriesPreview = async (
    nextCompensate = seriesCompensateConflicts
  ) => {
    if (!canPreviewSeries || !isValidDuration(parsedDuration)) return;
    setSeriesPreviewError(null);
    onClearWarnings?.();
    try {
      const result = await previewSeriesMutation.mutateAsync({
        customerId: customerIds[0],
        customerIds,
        frequency: seriesFrequency,
        monthlyMode:
          seriesFrequency === 'MONTHLY' ? seriesMonthlyMode : undefined,
        weekdays: seriesFrequency === 'MONTHLY' ? undefined : seriesWeekdays,
        startTime,
        durationMinutes: parsedDuration,
        startDate: date,
        endType: seriesEndType,
        occurrenceCount:
          seriesEndType === 'OCCURRENCE_COUNT' ? parsedSeriesCount : undefined,
        endDate: seriesEndType === 'UNTIL_DATE' ? seriesEndDate : undefined,
        compensateSkippedConflicts:
          seriesEndType === 'OCCURRENCE_COUNT' ? nextCompensate : false,
      });
      setSeriesPreview(result);
    } catch (error: any) {
      setSeriesPreview(null);
      setSeriesPreviewError(
        error?.response?.data?.message ||
          'Não foi possível gerar a prévia da série.'
      );
    }
  };

  const parsedBillingAmount = Number(billingAmount.replace(',', '.'));
  const isBillingValid = useMemo(() => {
    if (!isSeriesMode || billingMode === 'NONE') return true;
    if (!Number.isFinite(parsedBillingAmount) || parsedBillingAmount <= 0) {
      return false;
    }
    if (billingMode === 'SINGLE_PACKAGE') {
      const inst = Number(billingInstallments);
      return (
        Boolean(billingFirstDueDate) &&
        Number.isInteger(inst) &&
        inst >= 1 &&
        inst <= 120
      );
    }
    if (billingMode === 'PERIODIC_RECURRENCE') {
      if (!billingFirstDueDate) return false;
      if (billingRecurrenceEndType === 'OCCURRENCE_COUNT') {
        const maxOcc = Number(billingRecurrenceOccurrences);
        return Number.isInteger(maxOcc) && maxOcc >= 1 && maxOcc <= 120;
      }
      return true;
    }
    return true;
  }, [
    isSeriesMode,
    billingMode,
    parsedBillingAmount,
    billingInstallments,
    billingFirstDueDate,
    billingRecurrenceEndType,
    billingRecurrenceOccurrences,
  ]);

  const canSubmit = isSeriesMode
    ? !isSubmitting &&
      Boolean(seriesPreview) &&
      seriesEffectiveCount > 0 &&
      (seriesConflictItems.length === 0 || seriesSkipConflicts) &&
      isBillingValid
    : !isSubmitting &&
      customerIds.length > 0 &&
      Boolean(date) &&
      Boolean(startTime) &&
      !durationError &&
      !endTimeError &&
      isValidDuration(parsedDuration);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !isValidDuration(parsedDuration)) {
      return;
    }

    if (isSeriesMode && onSubmitSeries) {
      let billing: SeriesBillingInput | undefined;
      if (billingMode !== 'NONE') {
        if (billingMode === 'SINGLE_PACKAGE') {
          const count = Number(billingInstallments) || 1;
          const firstDate = new Date(`${billingFirstDueDate}T12:00:00`);
          const dueDates = Array.from({ length: count }, (_, idx) =>
            format(addMonths(firstDate, idx), 'yyyy-MM-dd')
          );
          billing = {
            mode: 'SINGLE_PACKAGE',
            amount: parsedBillingAmount,
            installmentCount: count,
            dueDates,
            notes: notes.trim() || undefined,
          };
        } else if (billingMode === 'PERIODIC_RECURRENCE') {
          billing = {
            mode: 'PERIODIC_RECURRENCE',
            amount: parsedBillingAmount,
            firstDueDate: billingFirstDueDate,
            notes: notes.trim() || undefined,
            recurrence: {
              frequency: billingFrequency,
              endType: billingRecurrenceEndType,
              maxOccurrences:
                billingRecurrenceEndType === 'OCCURRENCE_COUNT'
                  ? Number(billingRecurrenceOccurrences) || 4
                  : undefined,
            },
          };
        } else {
          billing = {
            mode: 'PER_APPOINTMENT',
            amount: parsedBillingAmount,
            notes: notes.trim() || undefined,
          };
        }
      }

      const seriesPayload: CreateAppointmentSeriesPayload = {
        customerId: customerIds[0],
        customerIds,
        frequency: seriesFrequency,
        monthlyMode:
          seriesFrequency === 'MONTHLY' ? seriesMonthlyMode : undefined,
        weekdays: seriesFrequency === 'MONTHLY' ? undefined : seriesWeekdays,
        startTime,
        durationMinutes: parsedDuration,
        startDate: date,
        endType: seriesEndType,
        occurrenceCount:
          seriesEndType === 'OCCURRENCE_COUNT' ? parsedSeriesCount : undefined,
        endDate: seriesEndType === 'UNTIL_DATE' ? seriesEndDate : undefined,
        compensateSkippedConflicts:
          seriesEndType === 'OCCURRENCE_COUNT'
            ? seriesCompensateConflicts
            : false,
        skipConflicts: seriesSkipConflicts,
        overbookDates: seriesAllowOverbooks
          ? seriesOutsideItems.map(o => o.date)
          : undefined,
        skippedDates: !seriesAllowOverbooks
          ? seriesOutsideItems.map(o => o.date)
          : undefined,
        notes: notes.trim() || undefined,
        billing,
      };
      onSubmitSeries(seriesPayload);
      return;
    }

    if (!selectedStartDate) {
      return;
    }

    const endsAtDate = new Date(
      selectedStartDate.getTime() + parsedDuration * 60_000
    );

    const payload: CreateAppointmentPayload | UpdateAppointmentPayload = {
      customerId: customerIds[0],
      customerIds,
      startsAt: selectedStartDate.toISOString(),
      endsAt: endsAtDate.toISOString(),
      notes: notes.trim() || undefined,
      allowOutsideAvailability,
      ...(isEditing && appointment?.seriesId ? { scope: editScope } : {}),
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
            {canToggleSeriesMode && (
              <ToggleButtonGroup
                value={formMode}
                exclusive
                size="small"
                fullWidth
                onChange={(_, val) => {
                  if (!val) return;
                  setFormMode(val);
                  setSeriesPreview(null);
                  setSeriesPreviewError(null);
                  onClearWarnings?.();
                }}
              >
                <ToggleButton value="SINGLE">Atendimento único</ToggleButton>
                <ToggleButton value="SERIES">
                  <EventRepeatIcon fontSize="small" sx={{ mr: 0.75 }} />
                  Série recorrente
                </ToggleButton>
              </ToggleButtonGroup>
            )}

            {isEditing && appointment?.seriesId && (
              <Box
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  fontWeight={600}
                  sx={{ display: 'block', mb: 0.5 }}
                >
                  Escopo da edição na série
                </Typography>
                <RadioGroup
                  row={!isMobile}
                  value={editScope}
                  onChange={e =>
                    setEditScope(e.target.value as AppointmentMutationScope)
                  }
                >
                  <FormControlLabel
                    value="SINGLE"
                    control={<Radio size="small" />}
                    label="Apenas esta sessão"
                  />
                  <FormControlLabel
                    value="THIS_AND_FOLLOWING"
                    control={<Radio size="small" />}
                    label="Esta e as próximas"
                  />
                </RadioGroup>
                <Typography variant="caption" color="text.secondary">
                  Sessões anteriores e sessões já concluídas permanecem
                  intactas.
                </Typography>
              </Box>
            )}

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
              multiple
              size="small"
              limitTags={3}
              options={customers}
              getOptionLabel={option => option.name}
              value={selectedCustomers}
              onChange={(_, values) => {
                setCustomerIds(values.map(v => v.id));
                setSeriesPreview(null);
              }}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderInput={params => (
                <TextField
                  {...params}
                  label="Clientes"
                  placeholder={
                    customerIds.length === 0
                      ? 'Selecione um ou mais clientes cadastrados'
                      : 'Adicionar outro cliente...'
                  }
                  required={customerIds.length === 0}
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
                label={isSeriesMode ? 'Data inicial' : 'Data'}
                type="date"
                value={date}
                onChange={e => {
                  setDate(e.target.value);
                  setAllowOutsideAvailability(false);
                  setSeriesPreview(null);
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

            {isSeriesMode && (
              <Stack spacing={2}>
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    fontWeight={600}
                    sx={{ display: 'block', mb: 0.75 }}
                  >
                    Frequência da recorrência
                  </Typography>
                  <ToggleButtonGroup
                    value={seriesFrequency}
                    exclusive
                    size="small"
                    fullWidth
                    onChange={(_, val) => {
                      if (!val) return;
                      setSeriesFrequency(val);
                      setSeriesPreview(null);
                    }}
                  >
                    <ToggleButton value="WEEKLY">Semanal</ToggleButton>
                    <ToggleButton value="BIWEEKLY">Quinzenal</ToggleButton>
                    <ToggleButton value="MONTHLY">Mensal</ToggleButton>
                  </ToggleButtonGroup>
                </Box>

                {seriesFrequency === 'MONTHLY' ? (
                  <Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      fontWeight={600}
                      sx={{ display: 'block', mb: 0.5 }}
                    >
                      Regra mensal (a partir da data inicial)
                    </Typography>
                    <RadioGroup
                      value={seriesMonthlyMode}
                      onChange={e => {
                        setSeriesMonthlyMode(
                          e.target.value as AppointmentSeriesMonthlyMode
                        );
                        setSeriesPreview(null);
                      }}
                    >
                      <FormControlLabel
                        value="DAY_OF_MONTH"
                        control={<Radio size="small" />}
                        label={monthlyRuleLabels.dayOfMonthLabel}
                      />
                      <FormControlLabel
                        value="NTH_WEEKDAY_OF_MONTH"
                        control={<Radio size="small" />}
                        label={monthlyRuleLabels.nthWeekdayLabel}
                      />
                    </RadioGroup>
                  </Box>
                ) : (
                  <Box>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      fontWeight={600}
                      sx={{ display: 'block', mb: 0.75 }}
                    >
                      Dias da semana
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                      {[1, 2, 3, 4, 5, 6, 0].map(day => {
                        const active = seriesWeekdays.includes(day);
                        return (
                          <Chip
                            key={day}
                            label={DAY_OF_WEEK_SHORT[day]}
                            color={active ? 'primary' : 'default'}
                            variant={active ? 'filled' : 'outlined'}
                            onClick={() => {
                              setSeriesWeekdays(prev =>
                                prev.includes(day)
                                  ? prev.filter(d => d !== day)
                                  : [...prev, day].sort((a, b) => a - b)
                              );
                              setSeriesPreview(null);
                            }}
                            sx={{ minHeight: isMobile ? 36 : 28 }}
                          />
                        );
                      })}
                    </Box>
                    {seriesFrequency === 'BIWEEKLY' && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', mt: 0.75 }}
                      >
                        Repete semana sim, semana não a partir da semana da data
                        inicial.
                      </Typography>
                    )}
                  </Box>
                )}

                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    fontWeight={600}
                    sx={{ display: 'block', mb: 0.75 }}
                  >
                    Término da série
                  </Typography>
                  <Stack spacing={1.5}>
                    <ToggleButtonGroup
                      value={seriesEndType}
                      exclusive
                      size="small"
                      fullWidth
                      onChange={(_, val) => {
                        if (!val) return;
                        setSeriesEndType(val);
                        setSeriesPreview(null);
                      }}
                    >
                      <ToggleButton value="OCCURRENCE_COUNT">
                        Por quantidade de sessões
                      </ToggleButton>
                      <ToggleButton value="UNTIL_DATE">
                        Até uma data
                      </ToggleButton>
                    </ToggleButtonGroup>

                    {seriesEndType === 'OCCURRENCE_COUNT' ? (
                      <TextField
                        size="small"
                        label="Quantidade de sessões"
                        type="number"
                        value={seriesOccurrenceCount}
                        onChange={e => {
                          setSeriesOccurrenceCount(e.target.value);
                          setSeriesPreview(null);
                        }}
                        inputProps={{ min: 1, max: 100 }}
                        helperText="Máximo de 100 sessões por operação (você poderá estender depois)"
                        fullWidth
                        sx={mobileInputSx}
                      />
                    ) : (
                      <TextField
                        size="small"
                        label="Data limite"
                        type="date"
                        value={seriesEndDate}
                        onChange={e => {
                          setSeriesEndDate(e.target.value);
                          setSeriesPreview(null);
                        }}
                        InputLabelProps={{ shrink: true }}
                        fullWidth
                        sx={mobileInputSx}
                      />
                    )}
                  </Stack>
                </Box>

                <Divider />

                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    fontWeight={600}
                    sx={{ display: 'block', mb: 1 }}
                  >
                    Cobrança da série (opcional)
                  </Typography>
                  <TextField
                    select
                    size="small"
                    label="Modo de cobrança"
                    value={billingMode}
                    onChange={e =>
                      setBillingMode(
                        e.target.value as AppointmentSeriesBillingMode
                      )
                    }
                    fullWidth
                    sx={mobileInputSx}
                  >
                    <MenuItem value="NONE">
                      Sem cobrança agora (definir depois)
                    </MenuItem>
                    <MenuItem
                      value="PERIODIC_RECURRENCE"
                      disabled={isMultiCustomerSelection}
                    >
                      Cobrança periódica (ex.: toda sexta ou mensal)
                    </MenuItem>
                    <MenuItem
                      value="SINGLE_PACKAGE"
                      disabled={isMultiCustomerSelection}
                    >
                      Pacote fechado (1 conta única ou parcelada)
                    </MenuItem>
                    <MenuItem value="PER_APPOINTMENT">
                      {isMultiCustomerSelection
                        ? '1 conta a receber por cliente em cada sessão'
                        : '1 conta a receber por sessão (1:1)'}
                    </MenuItem>
                  </TextField>
                  {isMultiCustomerSelection && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: 'block', mt: 0.75 }}
                    >
                      Para séries com múltiplos clientes, gere cobranças
                      individuais por participante no detalhe ou escolha 1 conta
                      por cliente em cada sessão.
                    </Typography>
                  )}

                  {billingMode !== 'NONE' && (
                    <Stack spacing={1.5} sx={{ mt: 1.5 }}>
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns:
                            billingMode === 'PER_APPOINTMENT'
                              ? '1fr'
                              : { xs: '1fr', sm: '1fr 1fr' },
                          gap: 1.5,
                        }}
                      >
                        <TextField
                          size="small"
                          label={
                            billingMode === 'SINGLE_PACKAGE'
                              ? 'Valor total do pacote (R$)'
                              : billingMode === 'PERIODIC_RECURRENCE'
                                ? 'Valor por cobrança (R$)'
                                : 'Valor por sessão (R$)'
                          }
                          type="number"
                          value={billingAmount}
                          onChange={e => setBillingAmount(e.target.value)}
                          inputProps={{ min: 0.01, step: '0.01' }}
                          required
                          fullWidth
                          sx={mobileInputSx}
                        />
                        {billingMode !== 'PER_APPOINTMENT' && (
                          <TextField
                            size="small"
                            label="Primeiro vencimento"
                            type="date"
                            value={billingFirstDueDate}
                            onChange={e =>
                              setBillingFirstDueDate(e.target.value)
                            }
                            InputLabelProps={{ shrink: true }}
                            required
                            fullWidth
                            sx={mobileInputSx}
                          />
                        )}
                      </Box>

                      {billingMode === 'SINGLE_PACKAGE' && (
                        <TextField
                          size="small"
                          label="Quantidade de parcelas"
                          type="number"
                          value={billingInstallments}
                          onChange={e => setBillingInstallments(e.target.value)}
                          inputProps={{ min: 1, max: 120 }}
                          helperText="Parcelas mensais a partir do primeiro vencimento"
                          fullWidth
                          sx={mobileInputSx}
                        />
                      )}

                      {billingMode === 'PERIODIC_RECURRENCE' && (
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: {
                              xs: '1fr',
                              sm: '1fr 1fr',
                            },
                            gap: 1.5,
                          }}
                        >
                          <TextField
                            select
                            size="small"
                            label="Frequência da cobrança"
                            value={billingFrequency}
                            onChange={e =>
                              setBillingFrequency(
                                e.target
                                  .value as AppointmentSeriesRecurrenceSummary['frequency']
                              )
                            }
                            fullWidth
                            sx={mobileInputSx}
                          >
                            <MenuItem value="WEEKLY">Semanal</MenuItem>
                            <MenuItem value="BIWEEKLY">Quinzenal</MenuItem>
                            <MenuItem value="MONTHLY">Mensal</MenuItem>
                          </TextField>

                          <TextField
                            select
                            size="small"
                            label="Duração da cobrança"
                            value={billingRecurrenceEndType}
                            onChange={e =>
                              setBillingRecurrenceEndType(
                                e.target.value as
                                  | 'INDEFINITE'
                                  | 'END_OF_YEAR'
                                  | 'OCCURRENCE_COUNT'
                              )
                            }
                            fullWidth
                            sx={mobileInputSx}
                          >
                            <MenuItem value="OCCURRENCE_COUNT">
                              Por nº de cobranças
                            </MenuItem>
                            <MenuItem value="END_OF_YEAR">
                              Até o fim do ano
                            </MenuItem>
                            <MenuItem value="INDEFINITE">Contínua</MenuItem>
                          </TextField>

                          {billingRecurrenceEndType === 'OCCURRENCE_COUNT' && (
                            <TextField
                              size="small"
                              label="Nº de cobranças"
                              type="number"
                              value={billingRecurrenceOccurrences}
                              onChange={e =>
                                setBillingRecurrenceOccurrences(e.target.value)
                              }
                              inputProps={{ min: 1, max: 120 }}
                              fullWidth
                              sx={mobileInputSx}
                            />
                          )}
                        </Box>
                      )}
                    </Stack>
                  )}
                </Box>

                <Divider />

                <Stack spacing={1.25}>
                  <Button
                    variant="outlined"
                    onClick={() => runSeriesPreview()}
                    disabled={!canPreviewSeries || previewSeriesMutation.isPending}
                    startIcon={
                      previewSeriesMutation.isPending ? (
                        <CircularProgress size={16} />
                      ) : (
                        <EventRepeatIcon />
                      )
                    }
                  >
                    {previewSeriesMutation.isPending
                      ? 'Verificando disponibilidade...'
                      : seriesPreview
                        ? 'Atualizar prévia das datas'
                        : 'Pré-visualizar datas da série'}
                  </Button>

                  {seriesPreviewError && (
                    <Alert severity="error">{seriesPreviewError}</Alert>
                  )}

                  {seriesPreview && (
                    <Stack spacing={1.25}>
                      <Alert
                        severity={
                          seriesConflictItems.length === 0 &&
                          seriesOutsideItems.length === 0
                            ? 'success'
                            : 'info'
                        }
                      >
                        <strong>{seriesEffectiveCount}</strong> sessão(ões)
                        pronta(s) para criação entre{' '}
                        {seriesPreview.occurrences[0]?.date
                          .split('-')
                          .reverse()
                          .join('/')}{' '}
                        e{' '}
                        {seriesPreview.occurrences[
                          seriesPreview.occurrences.length - 1
                        ]?.date
                          .split('-')
                          .reverse()
                          .join('/')}
                        .
                      </Alert>

                      {seriesConflictItems.length > 0 && (
                        <Alert severity="warning">
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            gutterBottom
                          >
                            {seriesConflictItems.length} data(s) com conflito de
                            horário
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.5}
                            flexWrap="wrap"
                            useFlexGap
                            sx={{ mb: 1 }}
                          >
                            {seriesConflictItems.map(item => (
                              <Chip
                                key={item.date}
                                size="small"
                                color="error"
                                variant="outlined"
                                label={`${item.date
                                  .split('-')
                                  .reverse()
                                  .join('/')}${
                                  item.conflictCustomerName
                                    ? ` (${item.conflictCustomerName})`
                                    : ''
                                }`}
                              />
                            ))}
                          </Stack>
                          <FormControlLabel
                            control={
                              <Checkbox
                                size="small"
                                checked={seriesSkipConflicts}
                                onChange={(_, checked) =>
                                  setSeriesSkipConflicts(checked)
                                }
                              />
                            }
                            label="Pular datas com conflito"
                          />
                          {seriesEndType === 'OCCURRENCE_COUNT' &&
                            seriesSkipConflicts && (
                              <FormControlLabel
                                control={
                                  <Checkbox
                                    size="small"
                                    checked={seriesCompensateConflicts}
                                    onChange={(_, checked) => {
                                      setSeriesCompensateConflicts(checked);
                                      void runSeriesPreview(checked);
                                    }}
                                  />
                                }
                                label="Compensar adicionando datas equivalentes ao final"
                              />
                            )}
                        </Alert>
                      )}

                      {seriesOutsideItems.length > 0 && (
                        <Alert severity="warning">
                          <Typography
                            variant="body2"
                            fontWeight={600}
                            gutterBottom
                          >
                            {seriesOutsideItems.length} data(s) sobre bloqueio
                            ou fora do expediente
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.5}
                            flexWrap="wrap"
                            useFlexGap
                            sx={{ mb: 1 }}
                          >
                            {seriesOutsideItems.map(item => (
                              <Chip
                                key={item.date}
                                size="small"
                                color="warning"
                                variant="outlined"
                                label={`${item.date
                                  .split('-')
                                  .reverse()
                                  .join('/')}${
                                  item.blockedReason
                                    ? ` (${item.blockedReason})`
                                    : ''
                                }`}
                              />
                            ))}
                          </Stack>
                          <FormControlLabel
                            control={
                              <Checkbox
                                size="small"
                                checked={seriesAllowOverbooks}
                                onChange={(_, checked) =>
                                  setSeriesAllowOverbooks(checked)
                                }
                              />
                            }
                            label="Confirmar essas datas como encaixe (desmarque para pulá-las)"
                          />
                        </Alert>
                      )}
                    </Stack>
                  )}
                </Stack>
              </Stack>
            )}

            {!isSeriesMode && (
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
            )}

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
              : isSeriesMode
                ? `Criar série (${seriesEffectiveCount})`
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
