import { useEffect, useState } from 'react';
import {
  Alert,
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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import {
  DAY_OF_WEEK_SHORT,
  type AppointmentSeriesEndType,
  type AppointmentSeriesSummary,
  type ExtendAppointmentSeriesPayload,
  type SeriesPreviewResponse,
} from '../types';
import {
  useExtendAppointmentSeries,
  usePreviewExtendAppointmentSeries,
} from '../hooks/useAppointments';

interface SeriesExtendDialogProps {
  open: boolean;
  series: AppointmentSeriesSummary | null;
  customerName?: string;
  onSuccess: (createdCount: number) => void;
  onClose: () => void;
}

export function SeriesExtendDialog({
  open,
  series,
  customerName,
  onSuccess,
  onClose,
}: Readonly<SeriesExtendDialogProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const previewMutation = usePreviewExtendAppointmentSeries();
  const extendMutation = useExtendAppointmentSeries();

  const [endType, setEndType] =
    useState<AppointmentSeriesEndType>('OCCURRENCE_COUNT');
  const [occurrenceCount, setOccurrenceCount] = useState('6');
  const [endDate, setEndDate] = useState('');
  const [skipConflicts, setSkipConflicts] = useState(true);
  const [compensateSkippedConflicts, setCompensateSkippedConflicts] =
    useState(false);
  const [allowAllOverbooks, setAllowAllOverbooks] = useState(false);
  const [preview, setPreview] = useState<SeriesPreviewResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setEndType('OCCURRENCE_COUNT');
    setOccurrenceCount('6');
    setEndDate('');
    setSkipConflicts(true);
    setCompensateSkippedConflicts(false);
    setAllowAllOverbooks(false);
    setPreview(null);
    setErrorMessage(null);
  }, [open, series?.id]);

  if (!series) return null;

  const parsedCount = Number(occurrenceCount);
  const canPreview =
    endType === 'OCCURRENCE_COUNT'
      ? Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 100
      : Boolean(endDate);

  const runPreview = async (nextCompensate = compensateSkippedConflicts) => {
    if (!canPreview) return;
    setErrorMessage(null);
    try {
      const result = await previewMutation.mutateAsync({
        seriesId: series.id,
        payload: {
          endType,
          occurrenceCount:
            endType === 'OCCURRENCE_COUNT' ? parsedCount : undefined,
          endDate: endType === 'UNTIL_DATE' ? endDate : undefined,
          compensateSkippedConflicts:
            endType === 'OCCURRENCE_COUNT' ? nextCompensate : false,
        },
      });
      setPreview(result);
    } catch (error: any) {
      setPreview(null);
      setErrorMessage(
        error?.response?.data?.message ||
          'Não foi possível gerar a prévia da extensão.'
      );
    }
  };

  const conflictItems =
    preview?.occurrences.filter(o => o.status === 'CONFLICT') ?? [];
  const outsideItems =
    preview?.occurrences.filter(o => o.status === 'OUTSIDE_AVAILABILITY') ?? [];
  const effectiveCount = preview
    ? preview.occurrences.filter(o => {
        if (o.status === 'CONFLICT') return false;
        if (o.status === 'OUTSIDE_AVAILABILITY') return allowAllOverbooks;
        return true;
      }).length
    : 0;

  const handleConfirm = async () => {
    if (!preview) return;
    setErrorMessage(null);

    const payload: ExtendAppointmentSeriesPayload = {
      endType,
      occurrenceCount: endType === 'OCCURRENCE_COUNT' ? parsedCount : undefined,
      endDate: endType === 'UNTIL_DATE' ? endDate : undefined,
      compensateSkippedConflicts:
        endType === 'OCCURRENCE_COUNT' ? compensateSkippedConflicts : false,
      skipConflicts,
      overbookDates: allowAllOverbooks
        ? outsideItems.map(o => o.date)
        : undefined,
      skippedDates: !allowAllOverbooks
        ? outsideItems.map(o => o.date)
        : undefined,
    };

    try {
      const result = await extendMutation.mutateAsync({
        seriesId: series.id,
        payload,
      });
      onSuccess(result.createdCount);
      onClose();
    } catch (error: any) {
      setErrorMessage(
        error?.response?.data?.message ||
          'Não foi possível estender a série. Atualize a prévia e tente novamente.'
      );
    }
  };

  const weekdaysLabel = series.weekdays
    .map(d => DAY_OF_WEEK_SHORT[d])
    .join(', ');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      fullScreen={isMobile}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <EventRepeatIcon color="primary" fontSize="small" />
          <span>Estender série recorrente</span>
        </Stack>
        <IconButton onClick={onClose} aria-label="Fechar" size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 2.5 }}>
        <Stack spacing={2.25} sx={{ mt: 1 }}>
          <Box
            sx={{
              p: 1.5,
              borderRadius: 1.5,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.default',
            }}
          >
            <Typography variant="body2" fontWeight={600}>
              {customerName || 'Série ativa'} • {weekdaysLabel} às{' '}
              {series.startTime} ({series.durationMinutes} min)
            </Typography>
            <Typography variant="caption" color="text.secondary">
              As novas sessões começam automaticamente após a última data atual
              da série ({series.plannedOccurrences} sessões existentes).
            </Typography>
          </Box>

          <ToggleButtonGroup
            value={endType}
            exclusive
            size="small"
            fullWidth
            onChange={(_, val) => {
              if (!val) return;
              setEndType(val);
              setPreview(null);
            }}
          >
            <ToggleButton value="OCCURRENCE_COUNT">
              Por quantidade de sessões
            </ToggleButton>
            <ToggleButton value="UNTIL_DATE">Até uma data</ToggleButton>
          </ToggleButtonGroup>

          {endType === 'OCCURRENCE_COUNT' ? (
            <TextField
              size="small"
              label="Quantas novas sessões adicionar"
              type="number"
              value={occurrenceCount}
              onChange={e => {
                setOccurrenceCount(e.target.value);
                setPreview(null);
              }}
              inputProps={{ min: 1, max: 100 }}
              helperText="Máximo de 100 sessões por operação"
              fullWidth
              sx={isMobile ? { '& input': { fontSize: '16px' } } : undefined}
            />
          ) : (
            <TextField
              size="small"
              label="Nova data limite"
              type="date"
              value={endDate}
              onChange={e => {
                setEndDate(e.target.value);
                setPreview(null);
              }}
              InputLabelProps={{ shrink: true }}
              fullWidth
              sx={isMobile ? { '& input': { fontSize: '16px' } } : undefined}
            />
          )}

          <Button
            variant="outlined"
            onClick={() => runPreview()}
            disabled={!canPreview || previewMutation.isPending}
            startIcon={
              previewMutation.isPending ? (
                <CircularProgress size={16} />
              ) : undefined
            }
          >
            {previewMutation.isPending
              ? 'Verificando disponibilidade...'
              : 'Pré-visualizar novas datas'}
          </Button>

          {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

          {preview && (
            <Stack spacing={1.5}>
              <Alert
                severity={
                  conflictItems.length === 0 && outsideItems.length === 0
                    ? 'success'
                    : 'info'
                }
              >
                <strong>{effectiveCount}</strong> nova(s) sessão(ões) pronta(s)
                para criação a partir de{' '}
                {preview.nextStartDate?.split('-').reverse().join('/')}.
              </Alert>

              {conflictItems.length > 0 && (
                <Alert severity="warning">
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    {conflictItems.length} data(s) com conflito de horário
                  </Typography>
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                    {conflictItems.map(item => (
                      <Chip
                        key={item.date}
                        size="small"
                        color="error"
                        variant="outlined"
                        label={`${item.date.split('-').reverse().join('/')}${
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
                        checked={skipConflicts}
                        onChange={(_, checked) => setSkipConflicts(checked)}
                      />
                    }
                    label="Pular datas com conflito"
                  />
                  {endType === 'OCCURRENCE_COUNT' && skipConflicts && (
                    <FormControlLabel
                      control={
                        <Checkbox
                          size="small"
                          checked={compensateSkippedConflicts}
                          onChange={(_, checked) => {
                            setCompensateSkippedConflicts(checked);
                            void runPreview(checked);
                          }}
                        />
                      }
                      label="Compensar adicionando datas equivalentes ao final"
                    />
                  )}
                </Alert>
              )}

              {outsideItems.length > 0 && (
                <Alert severity="warning">
                  <Typography variant="body2" fontWeight={600} gutterBottom>
                    {outsideItems.length} data(s) sobre bloqueio ou fora do
                    expediente
                  </Typography>
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                    {outsideItems.map(item => (
                      <Chip
                        key={item.date}
                        size="small"
                        color="warning"
                        variant="outlined"
                        label={`${item.date.split('-').reverse().join('/')}${
                          item.blockedReason ? ` (${item.blockedReason})` : ''
                        }`}
                      />
                    ))}
                  </Stack>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={allowAllOverbooks}
                        onChange={(_, checked) => setAllowAllOverbooks(checked)}
                      />
                    }
                    label="Confirmar essas datas como encaixe (desmarque para pulá-las)"
                  />
                </Alert>
              )}
            </Stack>
          )}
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
        <Button onClick={onClose} disabled={extendMutation.isPending}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={handleConfirm}
          disabled={
            !preview ||
            effectiveCount === 0 ||
            (conflictItems.length > 0 && !skipConflicts) ||
            extendMutation.isPending
          }
        >
          {extendMutation.isPending
            ? 'Estendendo...'
            : `Adicionar ${effectiveCount} sessão(ões)`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
