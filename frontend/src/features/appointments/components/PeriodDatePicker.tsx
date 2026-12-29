import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Popover,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import {
  PickersDay,
  type PickersDayProps,
} from '@mui/x-date-pickers/PickersDay';
import {
  addDays,
  addMonths,
  endOfWeek,
  isSameDay,
  isWithinInterval,
  startOfWeek,
} from 'date-fns';

interface PeriodDatePickerProps {
  currentDate: Date;
  periodLabel: string;
  highlightWeek: boolean;
  onSelectDate: (date: Date) => void;
}

interface WeekHighlightDayProps extends PickersDayProps<Date> {
  weekStart?: Date;
  weekEnd?: Date;
}

function WeekHighlightDay({
  day,
  weekStart,
  weekEnd,
  outsideCurrentMonth,
  sx,
  ...other
}: WeekHighlightDayProps) {
  const inActiveWeek =
    Boolean(weekStart && weekEnd) &&
    isWithinInterval(day, { start: weekStart!, end: weekEnd! });
  const isStart = Boolean(weekStart) && isSameDay(day, weekStart!);
  const isEnd = Boolean(weekEnd) && isSameDay(day, weekEnd!);

  return (
    <PickersDay
      {...other}
      day={day}
      outsideCurrentMonth={outsideCurrentMonth}
      sx={[
        inActiveWeek
          ? {
              borderRadius: 0,
              bgcolor: 'primary.lighter',
              '&:hover, &:focus': {
                bgcolor: 'action.selected',
              },
              ...(isStart && {
                borderTopLeftRadius: '50%',
                borderBottomLeftRadius: '50%',
              }),
              ...(isEnd && {
                borderTopRightRadius: '50%',
                borderBottomRightRadius: '50%',
              }),
            }
          : {},
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  );
}

/**
 * Seletor interativo de data para a barra de navegação da Agenda.
 *
 * Exibe `DateCalendar` em `Popover` no desktop e em `Dialog` no mobile web,
 * com destaque da semana ativa na visão semanal e atalhos de salto rápido.
 */
export function PeriodDatePicker({
  currentDate,
  periodLabel,
  highlightWeek,
  onSelectDate,
}: Readonly<PeriodDatePickerProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const weekRange = useMemo(() => {
    if (!highlightWeek) return { start: undefined, end: undefined };
    return {
      start: startOfWeek(currentDate, { weekStartsOn: 1 }),
      end: endOfWeek(currentDate, { weekStartsOn: 1 }),
    };
  }, [currentDate, highlightWeek]);

  const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handlePick = (nextDate: Date | null) => {
    if (!nextDate) return;
    onSelectDate(nextDate);
    handleClose();
  };

  const shortcuts = [
    { label: 'Hoje', getDate: () => new Date() },
    { label: '+7 dias', getDate: () => addDays(new Date(), 7) },
    { label: '+30 dias', getDate: () => addDays(new Date(), 30) },
    { label: 'Próximo mês', getDate: () => addMonths(new Date(), 1) },
  ];

  const calendarBody = (
    <Box sx={{ display: 'flex', flexDirection: 'column' }}>
      <DateCalendar
        value={currentDate}
        onChange={handlePick}
        views={['year', 'month', 'day']}
        slots={highlightWeek ? { day: WeekHighlightDay } : undefined}
        slotProps={
          highlightWeek
            ? {
                day: {
                  weekStart: weekRange.start,
                  weekEnd: weekRange.end,
                } as Partial<WeekHighlightDayProps>,
              }
            : undefined
        }
        sx={{
          mx: 'auto',
          width: '100%',
          maxWidth: 320,
          '& .MuiPickersDay-root': {
            fontVariantNumeric: 'tabular-nums',
          },
        }}
      />
      <Divider />
      <Stack
        direction="row"
        spacing={0.75}
        flexWrap="wrap"
        useFlexGap
        sx={{ px: 2, py: 1.25 }}
      >
        {shortcuts.map(shortcut => (
          <Button
            key={shortcut.label}
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => handlePick(shortcut.getDate())}
            sx={{
              borderColor: 'divider',
              textTransform: 'none',
              fontSize: '0.78rem',
              px: 1.25,
              minHeight: isMobile ? 36 : 30,
            }}
          >
            {shortcut.label}
          </Button>
        ))}
      </Stack>
    </Box>
  );

  return (
    <>
      <Button
        size="small"
        color="inherit"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Selecionar data da agenda: ${periodLabel}`}
        startIcon={<CalendarMonthIcon fontSize="small" color="primary" />}
        endIcon={
          <KeyboardArrowDownIcon
            fontSize="small"
            sx={{
              color: 'text.secondary',
              transition: 'transform 180ms ease',
              transform: open ? 'rotate(180deg)' : 'none',
            }}
          />
        }
        sx={{
          px: 1.25,
          py: 0.6,
          minWidth: 0,
          maxWidth: '100%',
          textTransform: 'capitalize',
          fontWeight: 600,
          fontSize: { xs: '0.875rem', sm: '0.95rem' },
          borderRadius: 1.5,
          border: '1px solid',
          borderColor: open ? 'primary.main' : 'transparent',
          bgcolor: open ? 'primary.lighter' : 'transparent',
          transition: 'background-color 150ms ease, border-color 150ms ease',
          '&:hover': {
            bgcolor: 'action.hover',
            borderColor: 'divider',
          },
          '& .MuiButton-startIcon': { mr: 0.75 },
          '& .MuiButton-endIcon': { ml: 0.5 },
        }}
      >
        <Box
          component="span"
          sx={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {periodLabel}
        </Box>
      </Button>

      {isMobile ? (
        <Dialog
          open={open}
          onClose={handleClose}
          fullWidth
          maxWidth="xs"
          aria-labelledby="period-date-picker-title"
        >
          <DialogTitle
            id="period-date-picker-title"
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              py: 1.25,
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Typography variant="subtitle1" component="span" fontWeight={600}>
              Ir para uma data
            </Typography>
            <IconButton size="small" onClick={handleClose} aria-label="Fechar">
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent sx={{ p: 0 }}>{calendarBody}</DialogContent>
        </Dialog>
      ) : (
        <Popover
          open={open}
          anchorEl={anchorEl}
          onClose={handleClose}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          slotProps={{
            paper: {
              sx: {
                mt: 0.75,
                borderRadius: 2.5,
                overflow: 'hidden',
                width: 320,
              },
            },
          }}
        >
          {calendarBody}
        </Popover>
      )}
    </>
  );
}
