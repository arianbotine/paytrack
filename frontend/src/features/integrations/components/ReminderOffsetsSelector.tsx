import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';

export const REMINDER_OFFSET_PRESETS = [
  { minutes: 0, label: 'No horário' },
  { minutes: 30, label: '30 min antes' },
  { minutes: 60, label: '1 hora antes' },
  { minutes: 1440, label: '1 dia antes' },
  { minutes: 2880, label: '2 dias antes' },
  { minutes: 4320, label: '3 dias antes' },
  { minutes: 10080, label: '1 semana antes' },
] as const;

export const MAX_REMINDER_MINUTES = 40320;
export const MAX_REMINDER_OVERRIDES = 5;

export function formatReminderOffset(minutes: number): string {
  if (minutes === 0) return 'No horário';
  if (minutes % 10080 === 0) {
    const weeks = minutes / 10080;
    return `${weeks} semana${weeks > 1 ? 's' : ''} antes`;
  }
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return `${days} dia${days > 1 ? 's' : ''} antes`;
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hora${hours > 1 ? 's' : ''} antes`;
  }
  return `${minutes} min antes`;
}

interface ReminderOffsetsSelectorProps {
  value: number[];
  onChange: (offsets: number[]) => void;
  disabled?: boolean;
  compact?: boolean;
}

export const ReminderOffsetsSelector: React.FC<ReminderOffsetsSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const [showCustom, setShowCustom] = useState(false);
  const [customAmount, setCustomAmount] = useState('2');
  const [customUnit, setCustomUnit] = useState<'minutes' | 'hours' | 'days'>(
    'hours'
  );
  const [customError, setCustomError] = useState<string | null>(null);

  const togglePreset = (minutes: number) => {
    if (disabled) return;
    if (value.includes(minutes)) {
      if (value.length === 1) return;
      onChange(value.filter(m => m !== minutes));
      return;
    }
    if (value.length >= MAX_REMINDER_OVERRIDES) return;
    onChange([...value, minutes].sort((a, b) => a - b));
  };

  const handleAddCustom = () => {
    const parsed = Number.parseInt(customAmount, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setCustomError('Informe um número inteiro válido.');
      return;
    }
    const multiplier =
      customUnit === 'days' ? 1440 : customUnit === 'hours' ? 60 : 1;
    const totalMinutes = parsed * multiplier;

    if (totalMinutes > MAX_REMINDER_MINUTES) {
      setCustomError('O limite do Google Calendar é de até 28 dias (40320 min).');
      return;
    }
    if (value.includes(totalMinutes)) {
      setShowCustom(false);
      setCustomError(null);
      return;
    }
    if (value.length >= MAX_REMINDER_OVERRIDES) {
      setCustomError('Máximo de 5 lembretes por evento.');
      return;
    }

    onChange([...value, totalMinutes].sort((a, b) => a - b));
    setCustomError(null);
    setShowCustom(false);
  };

  const customSelected = value.filter(
    m => !REMINDER_OFFSET_PRESETS.some(preset => preset.minutes === m)
  );

  return (
    <Box>
      <Stack
        direction="row"
        spacing={0.75}
        flexWrap="wrap"
        useFlexGap
        alignItems="center"
      >
        {REMINDER_OFFSET_PRESETS.map(preset => {
          const selected = value.includes(preset.minutes);
          const atLimit = !selected && value.length >= MAX_REMINDER_OVERRIDES;
          return (
            <Chip
              key={preset.minutes}
              label={preset.label}
              size={compact ? 'small' : 'medium'}
              color={selected ? 'primary' : 'default'}
              variant={selected ? 'filled' : 'outlined'}
              disabled={disabled || atLimit}
              onClick={() => togglePreset(preset.minutes)}
              sx={{ borderRadius: 999 }}
            />
          );
        })}

        {customSelected.map(minutes => (
          <Chip
            key={minutes}
            label={formatReminderOffset(minutes)}
            size={compact ? 'small' : 'medium'}
            color="primary"
            disabled={disabled}
            onDelete={
              value.length > 1 && !disabled
                ? () => onChange(value.filter(m => m !== minutes))
                : undefined
            }
            sx={{ borderRadius: 999 }}
          />
        ))}

        {!showCustom && value.length < MAX_REMINDER_OVERRIDES && !disabled && (
          <Button
            size="small"
            variant="text"
            startIcon={<AddIcon fontSize="small" />}
            onClick={() => setShowCustom(true)}
            sx={{ textTransform: 'none', minHeight: 32 }}
          >
            Personalizar
          </Button>
        )}
      </Stack>

      {showCustom && !disabled && (
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          alignItems={{ xs: 'stretch', sm: 'flex-start' }}
          sx={{ mt: 1.25 }}
        >
          <TextField
            size="small"
            label="Tempo"
            type="number"
            value={customAmount}
            onChange={e => {
              setCustomAmount(e.target.value);
              setCustomError(null);
            }}
            inputProps={{ min: 0, max: MAX_REMINDER_MINUTES }}
            error={Boolean(customError)}
            helperText={customError || undefined}
            sx={{ width: { xs: '100%', sm: 110 } }}
          />
          <FormControl size="small" sx={{ minWidth: 130 }}>
            <InputLabel id="custom-offset-unit-label">Unidade</InputLabel>
            <Select
              labelId="custom-offset-unit-label"
              label="Unidade"
              value={customUnit}
              onChange={e =>
                setCustomUnit(e.target.value as 'minutes' | 'hours' | 'days')
              }
            >
              <MenuItem value="minutes">Minutos</MenuItem>
              <MenuItem value="hours">Horas</MenuItem>
              <MenuItem value="days">Dias</MenuItem>
            </Select>
          </FormControl>
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="contained"
              onClick={handleAddCustom}
              sx={{ height: 40 }}
            >
              Adicionar
            </Button>
            <Button
              size="small"
              variant="text"
              onClick={() => {
                setShowCustom(false);
                setCustomError(null);
              }}
              sx={{ height: 40 }}
            >
              Cancelar
            </Button>
          </Stack>
        </Stack>
      )}

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: 'block', mt: 0.75 }}
      >
        Selecione de 1 a 5 alertas (até 28 dias antes do vencimento).
      </Typography>
    </Box>
  );
};
