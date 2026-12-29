import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { format } from 'date-fns';
import {
  DAY_OF_WEEK_LABELS,
  type AvailabilityRule,
  type CreateSchedulingBlockPayload,
  type SchedulingBlock,
} from '../types';

interface AvailabilityDialogProps {
  open: boolean;
  initialRules: AvailabilityRule[];
  defaultDurationMinutes: number;
  timeZone: string;
  blocks: SchedulingBlock[];
  canManage: boolean;
  isSavingRules: boolean;
  isSavingBlock: boolean;
  onSaveRules: (payload: {
    rules: AvailabilityRule[];
    defaultDurationMinutes: number;
    timeZone: string;
  }) => void;
  onCreateBlock: (payload: CreateSchedulingBlockPayload) => void;
  onDeleteBlock: (id: string) => void;
  onClose: () => void;
}

type BlockMode = 'TIME_RANGE' | 'ALL_DAY' | 'DATE_RANGE';

const PRESET_BUSINESS_HOURS: AvailabilityRule[] = [1, 2, 3, 4, 5].flatMap(
  dayOfWeek => [
    { dayOfWeek, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek, startTime: '14:00', endTime: '18:00' },
  ]
);

const TIMEZONE_OPTIONS = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Cuiaba',
  'America/Fortaleza',
  'America/Belem',
  'America/Rio_Branco',
];

export function AvailabilityDialog({
  open,
  initialRules,
  defaultDurationMinutes,
  timeZone,
  blocks,
  canManage,
  isSavingRules,
  isSavingBlock,
  onSaveRules,
  onCreateBlock,
  onDeleteBlock,
  onClose,
}: Readonly<AvailabilityDialogProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [tab, setTab] = useState(0);
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [duration, setDuration] = useState(defaultDurationMinutes);
  const [tz, setTz] = useState(timeZone);

  const [blockMode, setBlockMode] = useState<BlockMode>('ALL_DAY');
  const [blockDate, setBlockDate] = useState(() =>
    format(new Date(), 'yyyy-MM-dd')
  );
  const [blockEndDate, setBlockEndDate] = useState(() =>
    format(new Date(), 'yyyy-MM-dd')
  );
  const [blockStartTime, setBlockStartTime] = useState('12:00');
  const [blockEndTime, setBlockEndTime] = useState('13:30');
  const [blockReason, setBlockReason] = useState('');

  useEffect(() => {
    if (!open) return;
    setRules(
      initialRules.map(r => ({
        dayOfWeek: r.dayOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
      }))
    );
    setDuration(defaultDurationMinutes);
    setTz(timeZone);
  }, [open, initialRules, defaultDurationMinutes, timeZone]);

  const addRangeForDay = (dayOfWeek: number) => {
    setRules(prev => [
      ...prev,
      { dayOfWeek, startTime: '08:00', endTime: '12:00' },
    ]);
  };

  const updateRule = (
    index: number,
    field: 'startTime' | 'endTime',
    value: string
  ) => {
    setRules(prev =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const removeRule = (index: number) => {
    setRules(prev => prev.filter((_, i) => i !== index));
  };

  const handleCreateBlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockDate) return;

    let startsAt: Date;
    let endsAt: Date;
    let allDay = false;

    if (blockMode === 'TIME_RANGE') {
      startsAt = new Date(`${blockDate}T${blockStartTime}:00`);
      endsAt = new Date(`${blockDate}T${blockEndTime}:00`);
    } else if (blockMode === 'ALL_DAY') {
      startsAt = new Date(`${blockDate}T00:00:00`);
      endsAt = new Date(`${blockDate}T23:59:59`);
      allDay = true;
    } else {
      startsAt = new Date(`${blockDate}T00:00:00`);
      endsAt = new Date(`${blockEndDate || blockDate}T23:59:59`);
      allDay = true;
    }

    onCreateBlock({
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      allDay,
      reason: blockReason.trim() || undefined,
    });
    setBlockReason('');
  };

  const mobileInputSx = isMobile
    ? { '& input, & .MuiSelect-select': { fontSize: '16px' } }
    : undefined;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={isMobile}
      fullWidth
      maxWidth="md"
      PaperProps={{ sx: isMobile ? { borderRadius: 0 } : undefined }}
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
          Disponibilidade e Bloqueios
        </Typography>
        <IconButton onClick={onClose} aria-label="Fechar" size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Horário de atendimento" />
          <Tab label={`Bloqueios (${blocks.length})`} />
        </Tabs>
      </Box>

      <DialogContent sx={{ flex: 1, overflowY: 'auto', pt: 2.5 }}>
        {!canManage && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Apenas usuários OWNER ou ADMIN podem alterar horários de atendimento
            e bloqueios.
          </Alert>
        )}

        {tab === 0 && (
          <Stack spacing={2.5}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              alignItems={{ sm: 'center' }}
              justifyContent="space-between"
            >
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} flex={1}>
                <FormControl size="small" sx={{ minWidth: 160, ...mobileInputSx }}>
                  <InputLabel id="default-duration-label">
                    Duração padrão
                  </InputLabel>
                  <Select
                    labelId="default-duration-label"
                    label="Duração padrão"
                    value={duration}
                    disabled={!canManage}
                    onChange={e => setDuration(Number(e.target.value))}
                  >
                    {[15, 30, 45, 60, 90, 120].map(m => (
                      <MenuItem key={m} value={m}>
                        {m} minutos
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl size="small" sx={{ minWidth: 200, ...mobileInputSx }}>
                  <InputLabel id="timezone-label">Fuso horário</InputLabel>
                  <Select
                    labelId="timezone-label"
                    label="Fuso horário"
                    value={tz}
                    disabled={!canManage}
                    onChange={e => setTz(e.target.value)}
                  >
                    {TIMEZONE_OPTIONS.map(option => (
                      <MenuItem key={option} value={option}>
                        {option}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Stack>

              {canManage && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AutoFixHighIcon />}
                  onClick={() => setRules(PRESET_BUSINESS_HOURS)}
                >
                  Padrão comercial (Seg–Sex)
                </Button>
              )}
            </Stack>

            <Divider />

            <Stack spacing={1.5}>
              {[1, 2, 3, 4, 5, 6, 0].map(dayOfWeek => {
                const dayEntries = rules
                  .map((rule, index) => ({ rule, index }))
                  .filter(item => item.rule.dayOfWeek === dayOfWeek);

                return (
                  <Box
                    key={dayOfWeek}
                    sx={{
                      p: 1.5,
                      borderRadius: 1.5,
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: dayEntries.length > 0 ? 1 : 0 }}
                    >
                      <Typography variant="body2" fontWeight={600}>
                        {DAY_OF_WEEK_LABELS[dayOfWeek]}
                      </Typography>
                      {canManage && (
                        <Button
                          size="small"
                          startIcon={<AddIcon />}
                          onClick={() => addRangeForDay(dayOfWeek)}
                        >
                          Adicionar faixa
                        </Button>
                      )}
                    </Stack>

                    {dayEntries.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        Sem atendimento
                      </Typography>
                    ) : (
                      <Stack spacing={1}>
                        {dayEntries.map(({ rule, index }) => (
                          <Stack
                            key={`${dayOfWeek}-${index}`}
                            direction="row"
                            spacing={1.5}
                            alignItems="center"
                          >
                            <TextField
                              type="time"
                              size="small"
                              label="Início"
                              value={rule.startTime}
                              disabled={!canManage}
                              onChange={e =>
                                updateRule(index, 'startTime', e.target.value)
                              }
                              InputLabelProps={{ shrink: true }}
                              sx={mobileInputSx}
                            />
                            <Typography variant="body2" color="text.secondary">
                              até
                            </Typography>
                            <TextField
                              type="time"
                              size="small"
                              label="Fim"
                              value={rule.endTime}
                              disabled={!canManage}
                              onChange={e =>
                                updateRule(index, 'endTime', e.target.value)
                              }
                              InputLabelProps={{ shrink: true }}
                              sx={mobileInputSx}
                            />
                            {canManage && (
                              <IconButton
                                size="small"
                                color="error"
                                aria-label="Remover faixa"
                                onClick={() => removeRule(index)}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            )}
                          </Stack>
                        ))}
                      </Stack>
                    )}
                  </Box>
                );
              })}
            </Stack>
          </Stack>
        )}

        {tab === 1 && (
          <Stack spacing={2.5}>
            {canManage && (
              <Box
                component="form"
                onSubmit={handleCreateBlockSubmit}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack spacing={2}>
                  <Typography variant="subtitle2" fontWeight={600}>
                    Novo bloqueio de não atendimento
                  </Typography>

                  <ToggleButtonGroup
                    value={blockMode}
                    exclusive
                    size="small"
                    onChange={(_, val) => val && setBlockMode(val)}
                  >
                    <ToggleButton value="TIME_RANGE">Horário</ToggleButton>
                    <ToggleButton value="ALL_DAY">Dia inteiro</ToggleButton>
                    <ToggleButton value="DATE_RANGE">Período</ToggleButton>
                  </ToggleButtonGroup>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      label={blockMode === 'DATE_RANGE' ? 'Data inicial' : 'Data'}
                      type="date"
                      value={blockDate}
                      onChange={e => setBlockDate(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                      required
                      fullWidth
                      sx={mobileInputSx}
                    />

                    {blockMode === 'DATE_RANGE' && (
                      <TextField
                        label="Data final"
                        type="date"
                        value={blockEndDate}
                        onChange={e => setBlockEndDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        required
                        fullWidth
                        sx={mobileInputSx}
                      />
                    )}

                    {blockMode === 'TIME_RANGE' && (
                      <>
                        <TextField
                          label="Início"
                          type="time"
                          value={blockStartTime}
                          onChange={e => setBlockStartTime(e.target.value)}
                          InputLabelProps={{ shrink: true }}
                          required
                          fullWidth
                          sx={mobileInputSx}
                        />
                        <TextField
                          label="Fim"
                          type="time"
                          value={blockEndTime}
                          onChange={e => setBlockEndTime(e.target.value)}
                          InputLabelProps={{ shrink: true }}
                          required
                          fullWidth
                          sx={mobileInputSx}
                        />
                      </>
                    )}
                  </Stack>

                  <TextField
                    label="Motivo (opcional)"
                    placeholder="Ex.: Feriado, Férias coletivas, Reunião externa"
                    value={blockReason}
                    onChange={e => setBlockReason(e.target.value)}
                    fullWidth
                    sx={mobileInputSx}
                  />

                  <Stack direction="row" justifyContent="flex-end">
                    <Button
                      type="submit"
                      variant="contained"
                      size="small"
                      disabled={isSavingBlock}
                    >
                      {isSavingBlock ? 'Salvando...' : 'Adicionar bloqueio'}
                    </Button>
                  </Stack>
                </Stack>
              </Box>
            )}

            <Box>
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
                Bloqueios cadastrados
              </Typography>
              {blocks.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Nenhum bloqueio cadastrado no período.
                </Typography>
              ) : (
                <List disablePadding>
                  {blocks.map(block => {
                    const start = new Date(block.startsAt);
                    const end = new Date(block.endsAt);
                    const rangeLabel = block.allDay
                      ? `${format(start, 'dd/MM/yyyy')} até ${format(
                          end,
                          'dd/MM/yyyy'
                        )} (Dia inteiro)`
                      : `${format(start, 'dd/MM/yyyy HH:mm')} – ${format(
                          end,
                          'HH:mm'
                        )}`;

                    return (
                      <ListItem
                        key={block.id}
                        divider
                        secondaryAction={
                          canManage ? (
                            <IconButton
                              edge="end"
                              color="error"
                              aria-label="Remover bloqueio"
                              onClick={() => onDeleteBlock(block.id)}
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          ) : undefined
                        }
                      >
                        <ListItemText
                          primary={block.reason || 'Bloqueio de não atendimento'}
                          secondary={rangeLabel}
                        />
                      </ListItem>
                    );
                  })}
                </List>
              )}
            </Box>
          </Stack>
        )}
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
        <Button onClick={onClose}>Fechar</Button>
        {tab === 0 && canManage && (
          <Button
            variant="contained"
            disabled={isSavingRules}
            onClick={() =>
              onSaveRules({
                rules,
                defaultDurationMinutes: duration,
                timeZone: tz,
              })
            }
          >
            {isSavingRules ? 'Salvando...' : 'Salvar horários'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
