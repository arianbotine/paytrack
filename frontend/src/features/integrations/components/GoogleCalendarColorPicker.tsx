import React from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Chip,
  Stack,
  Tooltip,
  Typography,
  alpha,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import {
  GOOGLE_CALENDAR_COLOR_OPTIONS,
  getContrastIconColor,
  getGoogleCalendarColorLabel,
  normalizeGoogleCalendarColor,
} from '../utils/googleCalendarColors';
import { CalendarColorDot } from './CalendarColorDot';

interface GoogleCalendarColorPickerProps {
  value: string | null;
  calendarName: string;
  onChange: (nextColor: string | null) => void;
  disabled?: boolean;
}

/**
 * Seletor inline da paleta oficial de 24 cores de agenda do Google Calendar
 * para configurar a etiqueta visual no PayTrack, com prévia ao vivo dos
 * indicadores desktop e mobile web.
 */
export const GoogleCalendarColorPicker: React.FC<
  GoogleCalendarColorPickerProps
> = ({ value, calendarName, onChange, disabled = false }) => {
  const normalizedValue = normalizeGoogleCalendarColor(value);
  const activeLabel = getGoogleCalendarColorLabel(normalizedValue);

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="body2" fontWeight={600} color="text.primary">
          Espelhe a cor que você usa no Google Calendar
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', mt: 0.25, maxWidth: '64ch' }}
        >
          Essa etiqueta é apenas visual no PayTrack para ajudar você a
          relacionar suas contas aos eventos da agenda. Ela não altera a cor
          dentro do Google Calendar.
        </Typography>
      </Box>

      <Box
        role="group"
        aria-label="Paleta de 24 cores da agenda do Google Calendar"
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(auto-fill, minmax(44px, 1fr))',
            sm: 'repeat(6, 44px)',
          },
          gap: 0.5,
          width: 'fit-content',
          maxWidth: '100%',
        }}
      >
        {GOOGLE_CALENDAR_COLOR_OPTIONS.map(option => {
          const isSelected = normalizedValue === option.hex;
          const iconColor = getContrastIconColor(option.hex);

          return (
            <Tooltip key={option.hex} title={option.label} placement="top">
              <span>
                <ButtonBase
                  type="button"
                  disabled={disabled}
                  aria-label={`Selecionar cor ${option.label}`}
                  aria-pressed={isSelected}
                  onClick={() => onChange(option.hex)}
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition:
                      'background-color 150ms ease, transform 150ms ease',
                    '&:hover': {
                      bgcolor: 'action.hover',
                    },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: 1,
                    },
                    '&.Mui-disabled': {
                      opacity: 0.5,
                    },
                  }}
                >
                  <Box
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      bgcolor: option.hex,
                      border: isSelected ? '2px solid' : '1px solid',
                      borderColor: theme =>
                        isSelected
                          ? theme.palette.text.primary
                          : theme.palette.mode === 'dark'
                            ? 'rgba(255, 255, 255, 0.28)'
                            : 'rgba(15, 23, 42, 0.18)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition:
                        'transform 150ms ease, border-color 150ms ease',
                      transform: isSelected ? 'scale(1.06)' : 'scale(1)',
                    }}
                  >
                    {isSelected && (
                      <CheckIcon sx={{ fontSize: 16, color: iconColor }} />
                    )}
                  </Box>
                </ButtonBase>
              </span>
            </Tooltip>
          );
        })}
      </Box>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.25}
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        justifyContent="space-between"
      >
        <Button
          type="button"
          size="small"
          variant={normalizedValue === null ? 'outlined' : 'text'}
          color="inherit"
          disabled={disabled}
          aria-pressed={normalizedValue === null}
          onClick={() => onChange(null)}
          startIcon={
            normalizedValue === null ? (
              <CheckIcon sx={{ fontSize: 16 }} />
            ) : undefined
          }
          sx={{
            textTransform: 'none',
            minHeight: { xs: 44, sm: 34 },
            px: 1.25,
            fontWeight: 500,
            color: normalizedValue === null ? 'text.primary' : 'text.secondary',
            borderColor:
              normalizedValue === null ? 'text.secondary' : 'divider',
          }}
        >
          Padrão do sistema (sem cor personalizada)
        </Button>

        {activeLabel && (
          <Typography variant="caption" color="text.secondary">
            Selecionada: <strong>{activeLabel}</strong>
          </Typography>
        )}
      </Stack>

      <Box
        sx={{
          px: 1.5,
          py: 1.25,
          borderRadius: 2,
          border: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', mb: 1 }}
        >
          Prévia nas contas sincronizadas ({calendarName})
        </Typography>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          flexWrap="wrap"
          useFlexGap
        >
          <Stack direction="row" spacing={0.75} alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Desktop:
            </Typography>
            {normalizedValue ? (
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                  px: 0.75,
                  py: 0.25,
                  borderRadius: 999,
                  border: 1,
                  borderColor: alpha(normalizedValue, 0.45),
                  bgcolor: alpha(normalizedValue, 0.12),
                  color: 'text.primary',
                }}
              >
                <CalendarColorDot color={normalizedValue} size={8} />
                <EventAvailableIcon
                  sx={{ fontSize: 15, color: 'text.primary' }}
                />
              </Box>
            ) : (
              <EventAvailableIcon
                sx={{ fontSize: 16, color: 'success.main' }}
              />
            )}
          </Stack>

          <Stack direction="row" spacing={0.75} alignItems="center">
            <Typography variant="caption" color="text.secondary">
              Mobile:
            </Typography>
            {normalizedValue ? (
              <Chip
                icon={
                  <CalendarColorDot
                    color={normalizedValue}
                    size={9}
                    sx={{ ml: 0.75, mr: -0.25 }}
                  />
                }
                label="Na agenda"
                size="small"
                variant="outlined"
                sx={{
                  height: 24,
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: 'text.primary',
                  borderColor: alpha(normalizedValue, 0.45),
                  bgcolor: alpha(normalizedValue, 0.12),
                }}
              />
            ) : (
              <Chip
                icon={<EventAvailableIcon sx={{ fontSize: 15 }} />}
                label="Na agenda"
                size="small"
                color="success"
                variant="outlined"
                sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600 }}
              />
            )}
          </Stack>
        </Stack>
      </Box>
    </Stack>
  );
};
