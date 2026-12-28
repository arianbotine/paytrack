import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Collapse,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  FormControlLabel,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CalendarToday from '@mui/icons-material/CalendarToday';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatCurrency } from '../utils/currencyUtils';
import {
  generateRecurrencePreviewDates,
  MONTH_OPTIONS,
  QUICK_RECURRENCE_FREQUENCIES,
  RECURRENCE_FREQUENCY_LABELS,
  SECONDARY_RECURRENCE_FREQUENCIES,
  type RecurrenceEndType,
  type RecurrenceFrequency,
  type RecurrenceInput,
} from '../utils/recurrenceUtils';

interface RecurrenceConfigSectionProps {
  value: RecurrenceInput;
  firstDueDate: string;
  amount: number;
  disabled?: boolean;
  errorMessage?: string | null;
  onChange: (next: RecurrenceInput) => void;
}

export const RecurrenceConfigSection: React.FC<
  RecurrenceConfigSectionProps
> = ({ value, firstDueDate, amount, disabled = false, errorMessage, onChange }) => {
  const [previewExpanded, setPreviewExpanded] = useState(false);

  const isSecondaryFrequency = SECONDARY_RECURRENCE_FREQUENCIES.includes(
    value.frequency
  );

  const startYear = useMemo(() => {
    const parsed = /^(\d{4})-(\d{2})-(\d{2})/.exec(firstDueDate || '');
    return parsed ? Number(parsed[1]) : new Date().getFullYear();
  }, [firstDueDate]);

  const yearOptions = useMemo(() => {
    return Array.from({ length: 10 }, (_, idx) => startYear + idx);
  }, [startYear]);

  const previewDates = useMemo(
    () => generateRecurrencePreviewDates(firstDueDate, value),
    [firstDueDate, value]
  );

  const handleFrequencyChange = (frequency: RecurrenceFrequency) => {
    onChange({ ...value, frequency });
  };

  const handleEndTypeChange = (endType: RecurrenceEndType) => {
    const next: RecurrenceInput = { ...value, endType };
    if (endType === 'UNTIL_MONTH') {
      next.endMonth = value.endMonth || 12;
      next.endYear = value.endYear || startYear;
    } else if (endType === 'OCCURRENCE_COUNT') {
      next.maxOccurrences = value.maxOccurrences || 12;
    }
    onChange(next);
  };

  const firstPreviewLabel = previewDates[0]
    ? format(new Date(`${previewDates[0]}T12:00:00`), 'MMM/yyyy', {
        locale: ptBR,
      })
    : '';
  const lastPreviewLabel =
    previewDates.length > 0
      ? format(
          new Date(`${previewDates[previewDates.length - 1]}T12:00:00`),
          'MMM/yyyy',
          { locale: ptBR }
        )
      : '';

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderRadius: 2,
        borderColor: errorMessage ? 'error.main' : 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Stack spacing={2}>
        <Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mb: 0.75, fontWeight: 500 }}
          >
            Espaçamento de geração
          </Typography>
          <Stack
            direction="row"
            spacing={0.75}
            flexWrap="wrap"
            useFlexGap
            alignItems="center"
          >
            {QUICK_RECURRENCE_FREQUENCIES.map(freq => {
              const selected = value.frequency === freq;
              return (
                <Chip
                  key={freq}
                  size="small"
                  label={RECURRENCE_FREQUENCY_LABELS[freq]}
                  clickable={!disabled}
                  disabled={disabled}
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() => handleFrequencyChange(freq)}
                  sx={{ minHeight: 32 }}
                />
              );
            })}

            <FormControl size="small" sx={{ minWidth: 145 }}>
              <InputLabel id="recurrence-other-frequency-label">
                Outro intervalo
              </InputLabel>
              <Select
                labelId="recurrence-other-frequency-label"
                label="Outro intervalo"
                value={isSecondaryFrequency ? value.frequency : ''}
                disabled={disabled}
                onChange={event => {
                  const chosen = event.target.value as RecurrenceFrequency;
                  if (chosen) handleFrequencyChange(chosen);
                }}
              >
                <MenuItem value="">
                  <em>Selecionar...</em>
                </MenuItem>
                {SECONDARY_RECURRENCE_FREQUENCIES.map(freq => (
                  <MenuItem key={freq} value={freq}>
                    {RECURRENCE_FREQUENCY_LABELS[freq]}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
        </Box>

        <Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mb: 1, fontWeight: 500 }}
          >
            Duração / término
          </Typography>
          <RadioGroup
            value={value.endType}
            onChange={event =>
              handleEndTypeChange(event.target.value as RecurrenceEndType)
            }
          >
            <Stack spacing={1}>
              <Box>
                <FormControlLabel
                  value="INDEFINITE"
                  disabled={disabled}
                  control={<Radio size="small" sx={{ p: 0.5, mr: 0.75 }} />}
                  label={
                    <Typography variant="body2" fontWeight={500}>
                      Sem data de término (contínua)
                    </Typography>
                  }
                  sx={{ m: 0, alignItems: 'center' }}
                />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', pl: 3.75, mt: 0.15 }}
                >
                  Gera os próximos 6 meses automaticamente e renova conforme o
                  tempo avança
                </Typography>
              </Box>

              <FormControlLabel
                value="END_OF_YEAR"
                disabled={disabled}
                control={<Radio size="small" sx={{ p: 0.5, mr: 0.75 }} />}
                label={
                  <Typography variant="body2">
                    Até o final do ano (Dez/{startYear})
                  </Typography>
                }
                sx={{ m: 0, alignItems: 'center' }}
              />

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                alignItems={{ xs: 'flex-start', sm: 'center' }}
              >
                <FormControlLabel
                  value="UNTIL_MONTH"
                  disabled={disabled}
                  control={<Radio size="small" sx={{ p: 0.5, mr: 0.75 }} />}
                  label={
                    <Typography variant="body2">
                      Até um mês específico
                    </Typography>
                  }
                  sx={{ m: 0, alignItems: 'center', minWidth: { sm: 190 } }}
                />
                {value.endType === 'UNTIL_MONTH' && (
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    sx={{ pl: { xs: 3.75, sm: 0 } }}
                  >
                    <FormControl size="small" sx={{ minWidth: 130 }}>
                      <InputLabel id="recurrence-end-month-label">
                        Mês
                      </InputLabel>
                      <Select
                        labelId="recurrence-end-month-label"
                        label="Mês"
                        value={value.endMonth ?? 12}
                        disabled={disabled}
                        onChange={event =>
                          onChange({
                            ...value,
                            endMonth: Number(event.target.value),
                          })
                        }
                      >
                        {MONTH_OPTIONS.map(m => (
                          <MenuItem key={m.value} value={m.value}>
                            {m.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <FormControl size="small" sx={{ minWidth: 96 }}>
                      <InputLabel id="recurrence-end-year-label">
                        Ano
                      </InputLabel>
                      <Select
                        labelId="recurrence-end-year-label"
                        label="Ano"
                        value={value.endYear ?? startYear}
                        disabled={disabled}
                        onChange={event =>
                          onChange({
                            ...value,
                            endYear: Number(event.target.value),
                          })
                        }
                      >
                        {yearOptions.map(y => (
                          <MenuItem key={y} value={y}>
                            {y}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Stack>
                )}
              </Stack>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                alignItems={{ xs: 'flex-start', sm: 'center' }}
              >
                <FormControlLabel
                  value="OCCURRENCE_COUNT"
                  disabled={disabled}
                  control={<Radio size="small" sx={{ p: 0.5, mr: 0.75 }} />}
                  label={
                    <Typography variant="body2">Após quantidade</Typography>
                  }
                  sx={{ m: 0, alignItems: 'center', minWidth: { sm: 190 } }}
                />
                {value.endType === 'OCCURRENCE_COUNT' && (
                  <Box sx={{ pl: { xs: 3.75, sm: 0 } }}>
                    <TextField
                      size="small"
                      type="number"
                      label="Ocorrências"
                      disabled={disabled}
                      value={value.maxOccurrences ?? 12}
                      onChange={event => {
                        const parsed = Number.parseInt(event.target.value, 10);
                        onChange({
                          ...value,
                          maxOccurrences: Number.isNaN(parsed)
                            ? 1
                            : Math.max(1, Math.min(120, parsed)),
                        });
                      }}
                      inputProps={{ min: 1, max: 120 }}
                      sx={{ width: 120 }}
                    />
                  </Box>
                )}
              </Stack>
            </Stack>
          </RadioGroup>
        </Box>

        {errorMessage && (
          <Typography variant="caption" color="error" role="alert">
            {errorMessage}
          </Typography>
        )}

        {previewDates.length > 0 && (
          <Box
            sx={{
              pt: 1,
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              justifyContent="space-between"
            >
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                <Box component="strong" sx={{ color: 'text.primary' }}>
                  {previewDates.length}{' '}
                  {previewDates.length === 1
                    ? 'conta (1x)'
                    : 'contas (1x cada)'}
                </Box>
                {amount > 0 ? ` de ${formatCurrency(amount)}` : ''}
                {firstPreviewLabel && lastPreviewLabel
                  ? ` · ${firstPreviewLabel} a ${lastPreviewLabel}`
                  : ''}
                {value.endType === 'INDEFINITE' ? ' (janela inicial)' : ''}
              </Typography>

              <Button
                size="small"
                variant="text"
                endIcon={
                  previewExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />
                }
                onClick={() => setPreviewExpanded(prev => !prev)}
                sx={{ minHeight: 32, px: 1 }}
              >
                {previewExpanded ? 'Ocultar datas' : 'Ver datas'}
              </Button>
            </Stack>

            <Collapse in={previewExpanded} unmountOnExit>
              <Box sx={{ mt: 1.5, maxHeight: 200, overflowY: 'auto', pr: 0.5 }}>
                <Grid container spacing={1}>
                  {previewDates.map((dateStr, idx) => (
                    <Grid item xs={12} sm={6} md={4} key={`${dateStr}-${idx}`}>
                      <Box
                        sx={{
                          px: 1.25,
                          py: 0.75,
                          borderRadius: 1.5,
                          border: 1,
                          borderColor: 'divider',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                        }}
                      >
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <CalendarToday
                            sx={{ fontSize: 13, color: 'text.secondary' }}
                          />
                          <Typography
                            variant="caption"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            #{idx + 1} ·{' '}
                            {format(
                              new Date(`${dateStr}T12:00:00`),
                              'dd/MM/yyyy'
                            )}
                          </Typography>
                        </Stack>
                        {amount > 0 && (
                          <Typography
                            variant="caption"
                            fontWeight={600}
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatCurrency(amount)}
                          </Typography>
                        )}
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            </Collapse>
          </Box>
        )}
      </Stack>
    </Paper>
  );
};
