import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Collapse,
  FormControlLabel,
  Link,
  Stack,
  Switch,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import type {
  CalendarReminderMethod,
  GoogleCalendarStatusResponse,
} from '../services/integrationsService';
import {
  ReminderOffsetsSelector,
  formatReminderOffset,
} from './ReminderOffsetsSelector';
import { CalendarColorDot } from './CalendarColorDot';

export interface CalendarReminderFormState {
  enabled: boolean;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
}

export interface CalendarReminderSubmissionError {
  code: 'GOOGLE_CALENDAR_REAUTH_REQUIRED' | 'GOOGLE_CALENDAR_REMINDER_FAILED';
  message: string;
}

interface CalendarReminderSectionProps {
  statusData?: GoogleCalendarStatusResponse;
  value: CalendarReminderFormState;
  onChange: (next: CalendarReminderFormState) => void;
  pendingInstallmentsCount: number;
  allInstallmentsSettled: boolean;
  disabled?: boolean;
  submissionError?: CalendarReminderSubmissionError | null;
  onDismissError?: () => void;
}

function formatSummaryLine(
  offsetsMinutes: readonly number[],
  reminderHour: string
): string {
  const formattedOffsets = offsetsMinutes
    .map(formatReminderOffset)
    .map(text => text.charAt(0).toLowerCase() + text.slice(1));
  if (formattedOffsets.length === 0) {
    return `Avisar às ${reminderHour}`;
  }
  if (formattedOffsets.length === 1) {
    return `Avisar ${formattedOffsets[0]} às ${reminderHour}`;
  }
  const last = formattedOffsets[formattedOffsets.length - 1];
  const rest = formattedOffsets.slice(0, -1).join(', ');
  return `Avisar ${rest} e ${last} às ${reminderHour}`;
}

export const CalendarReminderSection: React.FC<
  CalendarReminderSectionProps
> = ({
  statusData,
  value,
  onChange,
  pendingInstallmentsCount,
  allInstallmentsSettled,
  disabled = false,
  submissionError = null,
  onDismissError,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const [customizeExpanded, setCustomizeExpanded] = useState(false);

  if (!statusData || !statusData.configured) {
    return null;
  }

  const renderIntegrationsAction = (
    label: string,
    options?: { inheritColor?: boolean; underline?: 'hover' | 'always' }
  ) => {
    const commonSx = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 0.5,
      fontWeight: 600,
      whiteSpace: 'nowrap' as const,
      flexShrink: 0,
      minHeight: isMobile ? 40 : 'auto',
    };

    if (isMobile) {
      return (
        <Button
          size="small"
          variant="text"
          color={options?.inheritColor ? 'inherit' : 'primary'}
          onClick={() => navigate('/integrations')}
          sx={{ ...commonSx, textTransform: 'none', px: 1 }}
        >
          {label}
        </Button>
      );
    }

    return (
      <Link
        href="/integrations"
        target="_blank"
        rel="noopener noreferrer"
        color={options?.inheritColor ? 'inherit' : 'primary'}
        underline={options?.underline ?? 'hover'}
        variant="body2"
        sx={commonSx}
      >
        {label}
        <OpenInNewIcon sx={{ fontSize: 14 }} />
      </Link>
    );
  };

  if (statusData.status === 'DISCONNECTED') {
    return (
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{
          px: 1.5,
          py: 1,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
          <EventAvailableIcon fontSize="small" color="disabled" />
          <Typography variant="body2" color="text.secondary">
            Lembrete no Google Calendar
          </Typography>
        </Stack>
        {renderIntegrationsAction('Conectar Google Calendar')}
      </Stack>
    );
  }

  if (statusData.status === 'REAUTH_REQUIRED') {
    return (
      <Alert
        severity="warning"
        sx={{ py: 0.5, borderRadius: 2 }}
        action={renderIntegrationsAction('Reconectar', {
          inheritColor: true,
          underline: 'always',
        })}
      >
        Reconecte o Google Calendar para agendar novos lembretes.
      </Alert>
    );
  }

  const switchDisabled = disabled || allInstallmentsSettled;
  const effectiveEnabled = value.enabled && !allInstallmentsSettled;
  const eventsCount = Math.max(0, pendingInstallmentsCount);

  return (
    <Box
      sx={{
        px: 1.5,
        py: 1,
        borderRadius: 2,
        border: 1,
        borderColor: submissionError
          ? 'error.main'
          : effectiveEnabled
            ? 'primary.main'
            : 'divider',
        transition: 'border-color 180ms ease',
      }}
    >
      {submissionError && (
        <Alert
          severity="error"
          role="alert"
          sx={{ mb: 1.25, borderRadius: 1.5 }}
        >
          <Stack spacing={1}>
            <Typography variant="body2">{submissionError.message}</Typography>
            <Stack
              direction="row"
              spacing={1}
              flexWrap="wrap"
              useFlexGap
              alignItems="center"
            >
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                disabled={disabled}
                onClick={() => {
                  onChange({ ...value, enabled: false });
                  onDismissError?.();
                }}
                sx={{ textTransform: 'none', minHeight: isMobile ? 40 : 'auto' }}
              >
                Desmarcar lembrete
              </Button>
              {submissionError.code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED' &&
                renderIntegrationsAction('Reconectar Google Calendar', {
                  inheritColor: true,
                  underline: 'always',
                })}
            </Stack>
          </Stack>
        </Alert>
      )}

      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        flexWrap="wrap"
        useFlexGap
      >
        <FormControlLabel
          sx={{ m: 0 }}
          control={
            <Switch
              size="small"
              checked={effectiveEnabled}
              disabled={switchDisabled}
              onChange={e =>
                onChange({ ...value, enabled: e.target.checked })
              }
            />
          }
          label={
            <Stack direction="row" spacing={0.75} alignItems="center">
              {statusData.calendarColor ? (
                <CalendarColorDot color={statusData.calendarColor} size={9} />
              ) : (
                <EventAvailableIcon
                  fontSize="small"
                  color={effectiveEnabled ? 'primary' : 'action'}
                />
              )}
              <Typography variant="body2" fontWeight={500}>
                Lembrete no Google Calendar
              </Typography>
            </Stack>
          }
        />

        {allInstallmentsSettled && (
          <Typography variant="caption" color="text.secondary">
            Parcelas já quitadas não geram lembrete
          </Typography>
        )}
      </Stack>

      <Collapse in={effectiveEnabled} timeout={180} unmountOnExit>
        <Stack spacing={1} sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            spacing={1}
            flexWrap="wrap"
            useFlexGap
          >
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatSummaryLine(value.offsetsMinutes, value.reminderHour)}
              {' • '}
              {eventsCount === 1 ? '1 evento' : `${eventsCount} eventos`}
            </Typography>
            <Button
              size="small"
              variant="text"
              color="primary"
              startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
              onClick={() => setCustomizeExpanded(prev => !prev)}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                minHeight: isMobile ? 36 : 28,
                px: 0.75,
              }}
            >
              {customizeExpanded ? 'Ocultar' : 'Alterar'}
            </Button>
          </Stack>

          <Collapse in={customizeExpanded} timeout={180} unmountOnExit>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'stretch', sm: 'flex-start' }}
              sx={{ pt: 0.75 }}
            >
              <TextField
                label="Horário"
                type="time"
                size="small"
                value={value.reminderHour}
                disabled={disabled}
                onChange={e =>
                  onChange({ ...value, reminderHour: e.target.value })
                }
                InputLabelProps={{ shrink: true }}
                sx={{
                  width: { xs: '100%', sm: 130 },
                  flexShrink: 0,
                  '& .MuiInputBase-input': {
                    fontSize: { xs: '1rem', md: '0.875rem' },
                  },
                }}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <ReminderOffsetsSelector
                  compact
                  value={value.offsetsMinutes}
                  disabled={disabled}
                  onChange={offsetsMinutes =>
                    onChange({ ...value, offsetsMinutes })
                  }
                />
              </Box>
            </Stack>
          </Collapse>
        </Stack>
      </Collapse>
    </Box>
  );
};
