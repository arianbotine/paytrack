import { useEffect, useRef } from 'react';
import {
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import { useCurrentTime } from '../hooks/useCurrentTime';
import {
  APPOINTMENT_STATUS_ACCENT_COLOR,
  APPOINTMENT_STATUS_COLORS,
  APPOINTMENT_STATUS_LABELS,
  DAY_OF_WEEK_SHORT,
  formatAppointmentCustomerLabel,
  getAppointmentFinancialBadge,
  getAppointmentParticipants,
  isActiveAppointmentStatus,
  type Appointment,
  type AvailabilityRule,
  type SchedulingBlock,
} from '../types';

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7);

function isHourWithinRules(
  dayOfWeek: number,
  hour: number,
  rules: AvailabilityRule[]
): boolean {
  if (rules.length === 0) return false;
  const hourMin = hour * 60;
  return rules.some(rule => {
    if (rule.dayOfWeek !== dayOfWeek) return false;
    const [sh, sm] = rule.startTime.split(':').map(Number);
    const [eh, em] = rule.endTime.split(':').map(Number);
    return hourMin >= sh * 60 + sm && hourMin < eh * 60 + em;
  });
}

function getBlocksForDay(day: Date, blocks: SchedulingBlock[]): SchedulingBlock[] {
  const dayStart = new Date(day);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(day);
  dayEnd.setHours(23, 59, 59, 999);

  return blocks.filter(block => {
    const start = new Date(block.startsAt);
    const end = new Date(block.endsAt);
    return start <= dayEnd && end >= dayStart;
  });
}

function isHourBlocked(day: Date, hour: number, blocks: SchedulingBlock[]): SchedulingBlock | undefined {
  const slotStart = new Date(day);
  slotStart.setHours(hour, 0, 0, 0);
  const slotEnd = new Date(day);
  slotEnd.setHours(hour + 1, 0, 0, 0);

  return blocks.find(block => {
    const start = new Date(block.startsAt);
    const end = new Date(block.endsAt);
    return start < slotEnd && end > slotStart;
  });
}

interface CommonCalendarProps {
  currentDate: Date;
  appointments: Appointment[];
  rules: AvailabilityRule[];
  blocks: SchedulingBlock[];
  timeZone?: string;
  selectedAppointmentId: string | null;
  canManageAppointments: boolean;
  canCreateReceivable: boolean;
  onSelectAppointment: (appointment: Appointment) => void;
  onSelectSlot: (dateStr: string, startTime: string) => void;
  onSelectDate: (date: Date) => void;
  onQuickCreateReceivable: (appointment: Appointment) => void;
}

export function WeekGridView({
  currentDate,
  appointments,
  rules,
  blocks,
  timeZone = 'America/Sao_Paulo',
  selectedAppointmentId,
  canManageAppointments,
  onSelectAppointment,
  onSelectSlot,
}: Readonly<CommonCalendarProps>) {
  const theme = useTheme();
  const nowInfo = useCurrentTime(timeZone);
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekContainsToday = days.some(
    day => format(day, 'yyyy-MM-dd') === nowInfo.dateKey
  );

  return (
    <Paper
      variant="outlined"
      sx={{
        overflowX: 'auto',
        borderRadius: 2,
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '64px repeat(7, minmax(130px, 1fr))',
          minWidth: 980,
        }}
      >
        <Box
          sx={{
            p: 1,
            borderBottom: '1px solid',
            borderRight: '1px solid',
            borderColor: 'divider',
          }}
        />
        {days.map(day => {
          const dayBlocks = getBlocksForDay(day, blocks);
          const allDayBlock = dayBlocks.find(b => b.allDay);
          const today = isToday(day);
          return (
            <Box
              key={day.toISOString()}
              sx={{
                p: 1.25,
                textAlign: 'center',
                borderBottom: '1px solid',
                borderRight: '1px solid',
                borderColor: 'divider',
                bgcolor: today ? 'primary.lighter' : 'background.paper',
              }}
            >
              <Typography
                variant="caption"
                color={today ? 'primary.main' : 'text.secondary'}
                fontWeight={600}
                sx={{ display: 'block', textTransform: 'capitalize' }}
              >
                {DAY_OF_WEEK_SHORT[day.getDay()]}
              </Typography>
              <Typography
                variant="subtitle1"
                fontWeight={700}
                color={today ? 'primary.main' : 'text.primary'}
              >
                {format(day, 'dd')}
              </Typography>
              {allDayBlock && (
                <Chip
                  icon={<BlockIcon sx={{ fontSize: 13 }} />}
                  label={allDayBlock.reason || 'Bloqueado'}
                  size="small"
                  sx={{ mt: 0.5, maxWidth: '100%', height: 20, fontSize: '0.68rem' }}
                />
              )}
            </Box>
          );
        })}

        {HOURS.map(hour => {
          const hourLabel = `${String(hour).padStart(2, '0')}:00`;
          const isCurrentHourRow =
            weekContainsToday &&
            nowInfo.isWithinVisibleHours &&
            nowInfo.hour === hour;
          return (
            <Box key={hour} sx={{ display: 'contents' }}>
              <Box
                sx={{
                  position: 'relative',
                  px: 1,
                  py: 1,
                  borderBottom: '1px solid',
                  borderRight: '1px solid',
                  borderColor: 'divider',
                  textAlign: 'right',
                  color: 'text.secondary',
                  fontSize: '0.75rem',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {hourLabel}
                {isCurrentHourRow && (
                  <Box
                    aria-label={`Horário atual ${nowInfo.formattedTime}`}
                    sx={{
                      position: 'absolute',
                      top: `${nowInfo.minutePercent}%`,
                      right: 4,
                      transform: 'translateY(-50%)',
                      px: 0.6,
                      py: 0.15,
                      borderRadius: 1,
                      bgcolor: 'error.main',
                      color: 'error.contrastText',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                      pointerEvents: 'none',
                      zIndex: 3,
                    }}
                  >
                    {nowInfo.formattedTime}
                  </Box>
                )}
              </Box>

              {days.map(day => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const showNowLine =
                  isCurrentHourRow && dateStr === nowInfo.dateKey;
                const inRules = isHourWithinRules(day.getDay(), hour, rules);
                const block = isHourBlocked(day, hour, blocks);
                const cellAppointments = appointments
                  .filter(appt => {
                    const start = new Date(appt.startsAt);
                    return isSameDay(start, day) && start.getHours() === hour;
                  })
                  .sort(
                    (a, b) =>
                      Number(isActiveAppointmentStatus(b.status)) -
                      Number(isActiveAppointmentStatus(a.status))
                  );

                const hasActiveAppointment = cellAppointments.some(appt =>
                  isActiveAppointmentStatus(appt.status)
                );
                const canClickSlot =
                  canManageAppointments && !hasActiveAppointment;
                const isMuted = !inRules || Boolean(block);

                return (
                  <Box
                    key={`${dateStr}-${hour}`}
                    onClick={() => {
                      if (canClickSlot) {
                        onSelectSlot(dateStr, hourLabel);
                      }
                    }}
                    sx={{
                      position: 'relative',
                      minHeight: 68,
                      p: 0.5,
                      borderBottom: '1px solid',
                      borderRight: '1px solid',
                      borderColor: 'divider',
                      bgcolor: isMuted
                        ? theme.palette.mode === 'light'
                          ? '#f1f5f9'
                          : 'rgba(148, 163, 184, 0.08)'
                        : 'background.paper',
                      cursor: canClickSlot ? 'pointer' : 'default',
                      transition: 'background-color 150ms ease',
                      '&:hover': canClickSlot
                        ? { bgcolor: 'action.hover' }
                        : undefined,
                    }}
                  >
                    {showNowLine && (
                      <Box
                        aria-hidden="true"
                        sx={{
                          position: 'absolute',
                          top: `${nowInfo.minutePercent}%`,
                          left: 0,
                          right: 0,
                          height: '2px',
                          bgcolor: 'error.main',
                          boxShadow: `0 0 0 1px ${theme.palette.background.paper}`,
                          pointerEvents: 'none',
                          zIndex: 2,
                          '&::before': {
                            content: '""',
                            position: 'absolute',
                            left: -3.5,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            bgcolor: 'error.main',
                          },
                        }}
                      />
                    )}
                    {block && !block.allDay && cellAppointments.length === 0 && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          display: 'block',
                          px: 0.5,
                          fontSize: '0.7rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Bloqueio: {block.reason || 'Indisponível'}
                      </Typography>
                    )}

                    <Stack spacing={0.5}>
                      {cellAppointments.map(appt => {
                        const participants = getAppointmentParticipants(appt);
                        const isMultiCustomer = participants.length > 1;
                        const fin = getAppointmentFinancialBadge(appt);
                        const isSelected = appt.id === selectedAppointmentId;
                        const isCancelled = appt.status === 'CANCELLED';
                        const isInactive = !isActiveAppointmentStatus(
                          appt.status
                        );
                        const showFinancialChip =
                          !isCancelled || fin.hasBilling;
                        const accentColor =
                          APPOINTMENT_STATUS_ACCENT_COLOR[appt.status];

                        return (
                          <Box
                            key={appt.id}
                            onClick={e => {
                              e.stopPropagation();
                              onSelectAppointment(appt);
                            }}
                            sx={{
                              p: 0.75,
                              borderRadius: 1.5,
                              border: '1px solid',
                              borderColor: isSelected
                                ? 'primary.main'
                                : 'divider',
                              borderLeftWidth: 3,
                              borderLeftColor: accentColor,
                              bgcolor: isSelected
                                ? 'primary.lighter'
                                : isInactive
                                  ? 'action.hover'
                                  : 'background.paper',
                              opacity: isCancelled ? 0.72 : isInactive ? 0.88 : 1,
                              cursor: 'pointer',
                              transition:
                                'border-color 150ms ease, background-color 150ms ease',
                              '&:hover': {
                                borderColor: 'primary.main',
                                borderLeftColor: accentColor,
                              },
                            }}
                          >
                            <Typography
                              variant="caption"
                              fontWeight={600}
                              sx={{
                                display: 'block',
                                textDecoration: isCancelled
                                  ? 'line-through'
                                  : 'none',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {formatAppointmentCustomerLabel(appt)}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{
                                display: 'block',
                                fontSize: '0.68rem',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {format(new Date(appt.startsAt), 'HH:mm')} –{' '}
                              {format(new Date(appt.endsAt), 'HH:mm')}
                            </Typography>
                            <Stack
                              direction="row"
                              spacing={0.5}
                              flexWrap="wrap"
                              useFlexGap
                              sx={{ mt: 0.5 }}
                            >
                              <Chip
                                label={APPOINTMENT_STATUS_LABELS[appt.status]}
                                color={APPOINTMENT_STATUS_COLORS[appt.status]}
                                size="small"
                                sx={{ height: 18, fontSize: '0.65rem' }}
                              />
                              {isMultiCustomer && (
                          <Chip
                            label={`${participants.length} clientes`}
                            variant="outlined"
                            size="small"
                          />
                        )}
                        {appt.series && appt.seriesOccurrenceIndex && (
                                <Chip
                                  icon={
                                    <EventRepeatIcon
                                      sx={{ fontSize: '12px !important' }}
                                    />
                                  }
                                  label={`${appt.seriesOccurrenceIndex}/${appt.series.plannedOccurrences}`}
                                  variant="outlined"
                                  size="small"
                                  sx={{
                                    height: 18,
                                    fontSize: '0.65rem',
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                />
                              )}
                              {appt.isOverbook && (
                                <Chip
                                  label="Encaixe"
                                  color="warning"
                                  variant="outlined"
                                  size="small"
                                  sx={{ height: 18, fontSize: '0.65rem' }}
                                />
                              )}
                              {showFinancialChip && (
                                <Chip
                                  label={fin.label}
                                  color={fin.color}
                                  variant="outlined"
                                  size="small"
                                  sx={{ height: 18, fontSize: '0.65rem' }}
                                />
                              )}
                            </Stack>
                          </Box>
                        );
                      })}
                      {canClickSlot && cellAppointments.length > 0 && (
                        <Stack
                          direction="row"
                          spacing={0.25}
                          alignItems="center"
                          justifyContent="center"
                          sx={{
                            py: 0.25,
                            borderRadius: 1,
                            border: '1px dashed',
                            borderColor: 'divider',
                            color: 'primary.main',
                          }}
                        >
                          <AddIcon sx={{ fontSize: 13 }} />
                          <Typography
                            variant="caption"
                            fontWeight={600}
                            sx={{ fontSize: '0.68rem' }}
                          >
                            Agendar
                          </Typography>
                        </Stack>
                      )}
                    </Stack>
                  </Box>
                );
              })}
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
}

export function DayTimelineView({
  currentDate,
  appointments,
  rules,
  blocks,
  timeZone = 'America/Sao_Paulo',
  selectedAppointmentId,
  canManageAppointments,
  canCreateReceivable,
  onSelectAppointment,
  onSelectSlot,
  onSelectDate,
  onQuickCreateReceivable,
  showMobileDayStrip = false,
}: Readonly<CommonCalendarProps & { showMobileDayStrip?: boolean }>) {
  const theme = useTheme();
  const nowInfo = useCurrentTime(timeZone);
  const nowLineRef = useRef<HTMLDivElement | null>(null);
  const hasScrolledRef = useRef(false);
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const dateStr = format(currentDate, 'yyyy-MM-dd');
  const isViewingToday = dateStr === nowInfo.dateKey;
  const dayBlocks = getBlocksForDay(currentDate, blocks);
  const allDayBlock = dayBlocks.find(b => b.allDay);

  useEffect(() => {
    if (
      !hasScrolledRef.current &&
      isViewingToday &&
      nowInfo.isWithinVisibleHours &&
      nowLineRef.current
    ) {
      hasScrolledRef.current = true;
      nowLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [isViewingToday, nowInfo.isWithinVisibleHours]);

  return (
    <Stack spacing={2}>
      {showMobileDayStrip && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: 0.5,
            py: 1,
            px: 0.5,
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          {weekDays.map(day => {
            const selected = isSameDay(day, currentDate);
            const hasAppt = appointments.some(
              a =>
                isActiveAppointmentStatus(a.status) &&
                isSameDay(new Date(a.startsAt), day)
            );
            const isBlocked = getBlocksForDay(day, blocks).some(b => b.allDay);
            return (
              <Box
                key={day.toISOString()}
                onClick={() => onSelectDate(day)}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectDate(day);
                }}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  py: 0.75,
                  borderRadius: 1.5,
                  cursor: 'pointer',
                  bgcolor: selected ? 'primary.main' : 'transparent',
                  color: selected ? 'primary.contrastText' : 'text.primary',
                }}
              >
                <Typography
                  variant="caption"
                  sx={{
                    fontSize: '0.7rem',
                    color: selected ? 'inherit' : 'text.secondary',
                  }}
                >
                  {DAY_OF_WEEK_SHORT[day.getDay()]}
                </Typography>
                <Typography variant="body2" fontWeight={700}>
                  {format(day, 'dd')}
                </Typography>
                <Box sx={{ height: 8, display: 'flex', alignItems: 'center' }}>
                  {isBlocked ? (
                    <Typography
                      variant="caption"
                      sx={{
                        fontSize: '0.65rem',
                        lineHeight: 1,
                        color: selected ? 'inherit' : 'text.secondary',
                      }}
                    >
                      ×
                    </Typography>
                  ) : hasAppt ? (
                    <Box
                      sx={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        bgcolor: selected ? 'primary.contrastText' : 'primary.main',
                      }}
                    />
                  ) : null}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}

      {allDayBlock && (
        <Paper
          variant="outlined"
          sx={{
            p: 1.5,
            borderRadius: 2,
            bgcolor: 'action.hover',
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <BlockIcon color="action" fontSize="small" />
          <Typography variant="body2" fontWeight={500}>
            Dia bloqueado: {allDayBlock.reason || 'Sem atendimento'}
          </Typography>
        </Paper>
      )}

      <Stack spacing={1.25}>
        {HOURS.map(hour => {
          const hourLabel = `${String(hour).padStart(2, '0')}:00`;
          const nextHourLabel = `${String(hour + 1).padStart(2, '0')}:00`;
          const showNowLine =
            isViewingToday &&
            nowInfo.isWithinVisibleHours &&
            nowInfo.hour === hour;
          const inRules = isHourWithinRules(currentDate.getDay(), hour, rules);
          const block = isHourBlocked(currentDate, hour, blocks);
          const hourAppointments = appointments
            .filter(appt => {
              const start = new Date(appt.startsAt);
              return isSameDay(start, currentDate) && start.getHours() === hour;
            })
            .sort(
              (a, b) =>
                Number(isActiveAppointmentStatus(b.status)) -
                Number(isActiveAppointmentStatus(a.status))
            );
          const hasActiveAppointment = hourAppointments.some(appt =>
            isActiveAppointmentStatus(appt.status)
          );

          return (
            <Box
              key={hour}
              sx={{
                display: 'grid',
                gridTemplateColumns: '52px minmax(0, 1fr)',
                gap: 1.25,
                alignItems: 'start',
              }}
            >
              <Box sx={{ position: 'relative', minHeight: 32 }}>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    display: 'block',
                    pt: 1,
                    fontVariantNumeric: 'tabular-nums',
                    fontWeight: 500,
                  }}
                >
                  {hourLabel}
                </Typography>
                {showNowLine && (
                  <Box
                    aria-label={`Horário atual ${nowInfo.formattedTime}`}
                    sx={{
                      position: 'absolute',
                      top: `${nowInfo.minutePercent}%`,
                      left: 0,
                      transform: 'translateY(-50%)',
                      px: 0.6,
                      py: 0.15,
                      borderRadius: 1,
                      bgcolor: 'error.main',
                      color: 'error.contrastText',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      lineHeight: 1.2,
                      fontVariantNumeric: 'tabular-nums',
                      pointerEvents: 'none',
                      zIndex: 3,
                    }}
                  >
                    {nowInfo.formattedTime}
                  </Box>
                )}
              </Box>

              <Stack spacing={1} sx={{ position: 'relative', minWidth: 0 }}>
                {showNowLine && (
                  <Box
                    ref={nowLineRef}
                    aria-hidden="true"
                    sx={{
                      position: 'absolute',
                      top: `${nowInfo.minutePercent}%`,
                      left: 0,
                      right: 0,
                      height: '2px',
                      bgcolor: 'error.main',
                      boxShadow: `0 0 0 1px ${theme.palette.background.paper}`,
                      pointerEvents: 'none',
                      zIndex: 2,
                      '&::before': {
                        content: '""',
                        position: 'absolute',
                        left: -3.5,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        bgcolor: 'error.main',
                      },
                    }}
                  />
                )}
                {hourAppointments.map(appt => {
                  const participants = getAppointmentParticipants(appt);
                  const isMultiCustomer = participants.length > 1;
                  const fin = getAppointmentFinancialBadge(appt);
                  const isSelected = appt.id === selectedAppointmentId;
                  const isCancelled = appt.status === 'CANCELLED';
                  const isInactive = !isActiveAppointmentStatus(appt.status);
                  const showFinancialChip = !isCancelled || fin.hasBilling;
                  const showQuickReceivable =
                    canCreateReceivable &&
                    !isMultiCustomer &&
                    !fin.hasBilling &&
                    !isCancelled;
                  const accentColor =
                    APPOINTMENT_STATUS_ACCENT_COLOR[appt.status];

                  return (
                    <Paper
                      key={appt.id}
                      variant="outlined"
                      onClick={() => onSelectAppointment(appt)}
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        borderColor: isSelected ? 'primary.main' : 'divider',
                        borderLeftWidth: 4,
                        borderLeftColor: accentColor,
                        bgcolor: isSelected
                          ? 'primary.lighter'
                          : isInactive
                            ? 'action.hover'
                            : 'background.paper',
                        opacity: isCancelled ? 0.75 : isInactive ? 0.9 : 1,
                        cursor: 'pointer',
                        transition:
                          'border-color 150ms ease, background-color 150ms ease',
                        '&:hover': {
                          borderColor: 'primary.main',
                          borderLeftColor: accentColor,
                        },
                      }}
                    >
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="flex-start"
                        spacing={1}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="subtitle2"
                            fontWeight={600}
                            sx={{
                              textDecoration: isCancelled
                                ? 'line-through'
                                : 'none',
                            }}
                            noWrap
                          >
                            {formatAppointmentCustomerLabel(appt)}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {format(new Date(appt.startsAt), 'HH:mm')} –{' '}
                            {format(new Date(appt.endsAt), 'HH:mm')}
                          </Typography>
                        </Box>
                        <Chip
                          label={APPOINTMENT_STATUS_LABELS[appt.status]}
                          color={APPOINTMENT_STATUS_COLORS[appt.status]}
                          size="small"
                        />
                      </Stack>

                      <Stack
                        direction="row"
                        spacing={0.75}
                        flexWrap="wrap"
                        useFlexGap
                        alignItems="center"
                        sx={{ mt: 1 }}
                      >
                        {isMultiCustomer && (
                          <Chip
                            label={`${participants.length} clientes`}
                            variant="outlined"
                            size="small"
                          />
                        )}
                        {appt.series && appt.seriesOccurrenceIndex && (
                          <Chip
                            icon={<EventRepeatIcon sx={{ fontSize: 14 }} />}
                            label={`Sessão ${appt.seriesOccurrenceIndex}/${appt.series.plannedOccurrences}`}
                            variant="outlined"
                            size="small"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          />
                        )}
                        {appt.isOverbook && (
                          <Chip
                            label="Encaixe"
                            color="warning"
                            variant="outlined"
                            size="small"
                          />
                        )}
                        {showFinancialChip && (
                          <Chip
                            label={
                              appt.receivable
                                ? `${fin.label} • ${formatCurrency(
                                    appt.receivable.amount
                                  )}`
                                : appt.series?.receivable
                                  ? `${fin.label} • ${formatCurrency(
                                      appt.series.receivable.amount
                                    )}`
                                  : fin.label
                            }
                            color={fin.color}
                            variant="outlined"
                            size="small"
                          />
                        )}
                      </Stack>

                      {showQuickReceivable && (
                        <Box sx={{ mt: 1.25 }}>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<ReceiptLongIcon />}
                            onClick={e => {
                              e.stopPropagation();
                              onQuickCreateReceivable(appt);
                            }}
                          >
                            Gerar conta a receber
                          </Button>
                        </Box>
                      )}
                    </Paper>
                  );
                })}

                {!hasActiveAppointment &&
                  (block ? (
                    <Box
                      onClick={() =>
                        canManageAppointments && onSelectSlot(dateStr, hourLabel)
                      }
                      sx={{
                        px: 1.5,
                        py: 1,
                        borderRadius: 1.5,
                        bgcolor: 'action.hover',
                        color: 'text.secondary',
                        cursor: canManageAppointments ? 'pointer' : 'default',
                        transition: 'background-color 150ms ease',
                        '&:hover': canManageAppointments
                          ? { bgcolor: 'action.selected' }
                          : undefined,
                      }}
                    >
                      <Typography variant="caption">
                        {hourLabel} – {nextHourLabel} • Bloqueio:{' '}
                        {block.reason || 'Sem atendimento'}
                      </Typography>
                    </Box>
                  ) : inRules ? (
                    <Box
                      onClick={() =>
                        canManageAppointments && onSelectSlot(dateStr, hourLabel)
                      }
                      sx={{
                        px: 1.5,
                        py: 1,
                        borderRadius: 1.5,
                        border: '1px dashed',
                        borderColor: 'divider',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: canManageAppointments ? 'pointer' : 'default',
                        '&:hover': canManageAppointments
                          ? { borderColor: 'primary.main', bgcolor: 'action.hover' }
                          : undefined,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {hourLabel} – {nextHourLabel} • Horário livre
                      </Typography>
                      {canManageAppointments && (
                        <Stack
                          direction="row"
                          spacing={0.25}
                          alignItems="center"
                          color="primary.main"
                        >
                          <AddIcon sx={{ fontSize: 15 }} />
                          <Typography
                            variant="caption"
                            fontWeight={600}
                            color="primary"
                          >
                            Agendar
                          </Typography>
                        </Stack>
                      )}
                    </Box>
                  ) : (
                    <Box
                      onClick={() =>
                        canManageAppointments && onSelectSlot(dateStr, hourLabel)
                      }
                      sx={{
                        px: 1.5,
                        py: 0.75,
                        borderRadius: 1.5,
                        bgcolor: 'action.hover',
                        color: 'text.secondary',
                        cursor: canManageAppointments ? 'pointer' : 'default',
                      }}
                    >
                      <Typography variant="caption">
                        Fora do expediente
                      </Typography>
                    </Box>
                  ))}
              </Stack>
            </Box>
          );
        })}
      </Stack>
    </Stack>
  );
}

export function MonthGridView({
  currentDate,
  appointments,
  blocks,
  onSelectDate,
  onSelectAppointment,
}: Readonly<CommonCalendarProps>) {
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {[1, 2, 3, 4, 5, 6, 0].map(d => (
          <Box
            key={d}
            sx={{ py: 1, textAlign: 'center', bgcolor: 'background.default' }}
          >
            <Typography variant="caption" fontWeight={600} color="text.secondary">
              {DAY_OF_WEEK_SHORT[d]}
            </Typography>
          </Box>
        ))}
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
        }}
      >
        {days.map(day => {
          const dayAppts = appointments.filter(a =>
            isSameDay(new Date(a.startsAt), day)
          );
          const dayBlocks = getBlocksForDay(day, blocks);
          const inMonth = isSameMonth(day, currentDate);
          const today = isToday(day);

          return (
            <Box
              key={day.toISOString()}
              onClick={() => onSelectDate(day)}
              sx={{
                minHeight: 108,
                p: 0.75,
                borderRight: '1px solid',
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: inMonth ? 'background.paper' : 'background.default',
                opacity: inMonth ? 1 : 0.55,
                cursor: 'pointer',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Typography
                variant="caption"
                fontWeight={today ? 700 : 500}
                color={today ? 'primary.main' : 'text.primary'}
              >
                {format(day, 'dd')}
              </Typography>

              <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                {dayBlocks.slice(0, 1).map(block => (
                  <Chip
                    key={block.id}
                    label={block.reason || 'Bloqueado'}
                    size="small"
                    sx={{ height: 18, fontSize: '0.65rem' }}
                  />
                ))}
                {dayAppts.slice(0, 3).map(appt => (
                  <Chip
                    key={appt.id}
                    label={`${format(new Date(appt.startsAt), 'HH:mm')} ${formatAppointmentCustomerLabel(
                      appt
                    )}`}
                    color={APPOINTMENT_STATUS_COLORS[appt.status]}
                    size="small"
                    onClick={e => {
                      e.stopPropagation();
                      onSelectAppointment(appt);
                    }}
                    sx={{
                      height: 20,
                      fontSize: '0.68rem',
                      justifyContent: 'flex-start',
                    }}
                  />
                ))}
                {dayAppts.length > 3 && (
                  <Typography variant="caption" color="text.secondary">
                    +{dayAppts.length - 3} mais
                  </Typography>
                )}
              </Stack>
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
}

export function AppointmentListView({
  appointments,
  timeZone = 'America/Sao_Paulo',
  selectedAppointmentId,
  onSelectAppointment,
}: Readonly<
  Pick<
    CommonCalendarProps,
    'appointments' | 'timeZone' | 'selectedAppointmentId' | 'onSelectAppointment'
  >
>) {
  const nowInfo = useCurrentTime(timeZone);

  if (appointments.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 2 }}>
        <Typography variant="body1" fontWeight={600} gutterBottom>
          Nenhum agendamento neste período
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Selecione outro período ou clique em &quot;Novo agendamento&quot; para
          registrar um atendimento.
        </Typography>
      </Paper>
    );
  }

  const hasTodayInList = appointments.some(
    appt => format(new Date(appt.startsAt), 'yyyy-MM-dd') === nowInfo.dateKey
  );
  const firstUpcomingIndex = appointments.findIndex(
    appt => new Date(appt.startsAt).getTime() >= nowInfo.nowMs
  );
  const showDividerAtIndex =
    hasTodayInList && firstUpcomingIndex >= 0 ? firstUpcomingIndex : null;
  const showDividerAtEnd = hasTodayInList && firstUpcomingIndex === -1;

  const nowDivider = (
    <Stack
      direction="row"
      alignItems="center"
      spacing={1.25}
      sx={{ py: 0.5 }}
      aria-label={`Momento atual ${nowInfo.formattedTime}`}
    >
      <Box sx={{ flex: 1, height: '2px', bgcolor: 'error.main', opacity: 0.7 }} />
      <Chip
        label={`Agora • ${nowInfo.formattedTime}`}
        color="error"
        size="small"
        sx={{
          height: 22,
          fontSize: '0.7rem',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
        }}
      />
      <Box sx={{ flex: 1, height: '2px', bgcolor: 'error.main', opacity: 0.7 }} />
    </Stack>
  );

  return (
    <Stack spacing={1.25}>
      {appointments.map((appt, index) => {
        const participants = getAppointmentParticipants(appt);
        const isMultiCustomer = participants.length > 1;
        const start = new Date(appt.startsAt);
        const end = new Date(appt.endsAt);
        const fin = getAppointmentFinancialBadge(appt);
        const isSelected = appt.id === selectedAppointmentId;
        const isCancelled = appt.status === 'CANCELLED';
        const isInactive = !isActiveAppointmentStatus(appt.status);
        const showFinancialChip = !isCancelled || fin.hasBilling;
        const accentColor = APPOINTMENT_STATUS_ACCENT_COLOR[appt.status];

        return (
          <Stack key={appt.id} spacing={1.25}>
            {showDividerAtIndex === index && nowDivider}
            <Paper
              variant="outlined"
              onClick={() => onSelectAppointment(appt)}
              sx={{
                p: 2,
                borderRadius: 2,
                borderColor: isSelected ? 'primary.main' : 'divider',
                borderLeftWidth: 4,
                borderLeftColor: accentColor,
                bgcolor: isSelected
                  ? 'primary.lighter'
                  : isInactive
                    ? 'action.hover'
                    : 'background.paper',
                opacity: isCancelled ? 0.75 : isInactive ? 0.9 : 1,
                cursor: 'pointer',
                transition:
                  'border-color 150ms ease, background-color 150ms ease',
                '&:hover': {
                  borderColor: 'primary.main',
                  borderLeftColor: accentColor,
                },
              }}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ sm: 'center' }}
                spacing={1}
              >
                <Box>
                  <Typography
                    variant="subtitle1"
                    fontWeight={600}
                    sx={{
                      textDecoration: isCancelled ? 'line-through' : 'none',
                    }}
                  >
                    {formatAppointmentCustomerLabel(appt)}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {format(start, "EEEE, dd 'de' MMM • HH:mm", { locale: ptBR })}{' '}
                    – {format(end, 'HH:mm')}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  <Chip
                    label={APPOINTMENT_STATUS_LABELS[appt.status]}
                    color={APPOINTMENT_STATUS_COLORS[appt.status]}
                    size="small"
                  />
                  {isMultiCustomer && (
                    <Chip
                      label={`${participants.length} clientes`}
                      variant="outlined"
                      size="small"
                    />
                  )}
                  {appt.series && appt.seriesOccurrenceIndex && (
                    <Chip
                      icon={<EventRepeatIcon sx={{ fontSize: 14 }} />}
                      label={`${appt.seriesOccurrenceIndex}/${appt.series.plannedOccurrences}`}
                      variant="outlined"
                      size="small"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    />
                  )}
                  {appt.isOverbook && (
                    <Chip
                      label="Encaixe"
                      color="warning"
                      variant="outlined"
                      size="small"
                    />
                  )}
                  {showFinancialChip && (
                    <Chip
                      label={
                        appt.receivable
                          ? `${fin.label} • ${formatCurrency(
                              appt.receivable.amount
                            )}`
                          : appt.series?.receivable
                            ? `${fin.label} • ${formatCurrency(
                                appt.series.receivable.amount
                              )}`
                            : fin.label
                      }
                      color={fin.color}
                      variant="outlined"
                      size="small"
                    />
                  )}
                </Stack>
              </Stack>
            </Paper>
          </Stack>
        );
      })}
      {showDividerAtEnd && nowDivider}
    </Stack>
  );
}
