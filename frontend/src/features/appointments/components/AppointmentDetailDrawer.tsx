import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControlLabel,
  IconButton,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PhoneIcon from '@mui/icons-material/Phone';
import EmailIcon from '@mui/icons-material/Email';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import {
  APPOINTMENT_STATUS_COLORS,
  APPOINTMENT_STATUS_LABELS,
  SERIES_RECURRENCE_FREQUENCY_LABELS,
  formatAppointmentCustomerLabel,
  formatSeriesRuleSummary,
  getAppointmentFinancialBadge,
  getAppointmentParticipants,
  getFinancialBadge,
  isActiveAppointmentStatus,
  type Appointment,
  type AppointmentMutationScope,
  type AppointmentParticipant,
  type AppointmentStatus,
} from '../types';

interface AppointmentDetailDrawerProps {
  appointment: Appointment | null;
  open: boolean;
  canManageAppointments: boolean;
  canCreateReceivable: boolean;
  isUpdatingStatus: boolean;
  onClose: () => void;
  onEdit: (appointment: Appointment) => void;
  onRescheduleAsNew: (appointment: Appointment) => void;
  onExtendSeries?: (appointment: Appointment) => void;
  onChangeStatus: (
    appointment: Appointment,
    status: AppointmentStatus,
    cancelReason?: string,
    scope?: AppointmentMutationScope
  ) => void;
  onChangeParticipantStatus?: (
    appointment: Appointment,
    participant: AppointmentParticipant,
    status: AppointmentStatus
  ) => void;
  onCreateReceivable: (
    appointment: Appointment,
    participant?: AppointmentParticipant
  ) => void;
  onCreateSeriesReceivable?: (
    appointment: Appointment,
    mode: 'SINGLE_PACKAGE' | 'PERIODIC_RECURRENCE'
  ) => void;
  onOpenReceivable: (receivableId: string) => void;
  onOpenReceivablesList?: () => void;
}

export function AppointmentDetailDrawer({
  appointment,
  open,
  canManageAppointments,
  canCreateReceivable,
  isUpdatingStatus,
  onClose,
  onEdit,
  onRescheduleAsNew,
  onExtendSeries,
  onChangeStatus,
  onChangeParticipantStatus,
  onCreateReceivable,
  onCreateSeriesReceivable,
  onOpenReceivable,
  onOpenReceivablesList,
}: Readonly<AppointmentDetailDrawerProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelScope, setCancelScope] =
    useState<AppointmentMutationScope>('SINGLE');

  if (!appointment) {
    return null;
  }

  const startDate = new Date(appointment.startsAt);
  const endDate = new Date(appointment.endsAt);
  const durationMinutes = Math.round(
    (endDate.getTime() - startDate.getTime()) / 60_000
  );
  const formattedDate = format(startDate, "EEEE, dd 'de' MMM yyyy", {
    locale: ptBR,
  });
  const formattedTimeRange = `${format(startDate, 'HH:mm')} – ${format(
    endDate,
    'HH:mm'
  )} (${durationMinutes} min)`;

  const participants = getAppointmentParticipants(appointment);
  const isMultiCustomer = participants.length > 1;
  const financialBadge = getAppointmentFinancialBadge(appointment);
  const series = appointment.series ?? null;
  const isInactive = !isActiveAppointmentStatus(appointment.status);
  const hasStarted = startDate.getTime() <= Date.now();
  const hasSeriesBilling = Boolean(
    series?.receivable || series?.accountRecurrence
  );
  const hasAnyBilling = Boolean(
    appointment.receivable ||
      hasSeriesBilling ||
      participants.some(p => Boolean(p.receivable))
  );
  const canGenerateReceivableNow =
    canCreateReceivable && !appointment.receivable && !hasSeriesBilling;

  const handleConfirmCancel = () => {
    onChangeStatus(
      appointment,
      'CANCELLED',
      cancelReason.trim() || undefined,
      series ? cancelScope : 'SINGLE'
    );
    setCancelReason('');
    setCancelScope('SINGLE');
    setCancelDialogOpen(false);
  };

  const content = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <Box
        sx={{
          px: 2.5,
          py: 2,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Typography variant="h6" fontWeight={600} noWrap>
              {formatAppointmentCustomerLabel(appointment)}
            </Typography>
            <Chip
              label={APPOINTMENT_STATUS_LABELS[appointment.status]}
              color={APPOINTMENT_STATUS_COLORS[appointment.status]}
              size="small"
            />
            {isMultiCustomer && (
              <Chip
                label={`${participants.length} clientes`}
                variant="outlined"
                size="small"
              />
            )}
            {appointment.isOverbook && (
              <Chip
                label="Encaixe"
                color="warning"
                variant="outlined"
                size="small"
              />
            )}
          </Stack>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            sx={{ mt: 0.75 }}
          >
            <AccessTimeIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant="body2" color="text.secondary">
              {formattedDate} • {formattedTimeRange}
            </Typography>
          </Stack>
        </Box>
        <IconButton onClick={onClose} aria-label="Fechar detalhes" size="small">
          <CloseIcon />
        </IconButton>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2.5 }}>
        <Stack spacing={2.5}>
          {!isMultiCustomer &&
            (appointment.customer.phone || appointment.customer.email) && (
              <Stack spacing={0.75}>
                {appointment.customer.phone && (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <PhoneIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    <Typography variant="body2">
                      {appointment.customer.phone}
                    </Typography>
                  </Stack>
                )}
                {appointment.customer.email && (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <EmailIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    <Typography variant="body2">
                      {appointment.customer.email}
                    </Typography>
                  </Stack>
                )}
              </Stack>
            )}

          {isMultiCustomer && (
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={600}
                sx={{ display: 'block', mb: 1 }}
              >
                Participantes ({participants.length})
              </Typography>
              <Stack spacing={1.25}>
                {participants.map(participant => {
                  const pFin = getFinancialBadge(participant.receivable);
                  const canActOnParticipant =
                    canManageAppointments &&
                    Boolean(onChangeParticipantStatus) &&
                    participant.status !== 'CANCELLED';

                  return (
                    <Box
                      key={participant.id}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'background.default',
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
                            variant="body2"
                            fontWeight={600}
                            sx={{
                              textDecoration:
                                participant.status === 'CANCELLED'
                                  ? 'line-through'
                                  : 'none',
                            }}
                            noWrap
                          >
                            {participant.customer.name}
                          </Typography>
                          {(participant.customer.phone ||
                            participant.customer.email) && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block' }}
                              noWrap
                            >
                              {[
                                participant.customer.phone,
                                participant.customer.email,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </Typography>
                          )}
                        </Box>
                        <Chip
                          label={APPOINTMENT_STATUS_LABELS[participant.status]}
                          color={APPOINTMENT_STATUS_COLORS[participant.status]}
                          size="small"
                        />
                      </Stack>

                      {canActOnParticipant && (
                        <Stack
                          direction="row"
                          spacing={0.75}
                          flexWrap="wrap"
                          useFlexGap
                          sx={{ mt: 1 }}
                        >
                          {participant.status === 'SCHEDULED' && (
                            <Button
                              size="small"
                              variant="outlined"
                              disabled={isUpdatingStatus}
                              onClick={() =>
                                onChangeParticipantStatus!(
                                  appointment,
                                  participant,
                                  'CONFIRMED'
                                )
                              }
                            >
                              Confirmar
                            </Button>
                          )}
                          {participant.status !== 'COMPLETED' && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="success"
                              disabled={isUpdatingStatus}
                              onClick={() =>
                                onChangeParticipantStatus!(
                                  appointment,
                                  participant,
                                  'COMPLETED'
                                )
                              }
                            >
                              Concluir
                            </Button>
                          )}
                          {hasStarted && participant.status !== 'NO_SHOW' && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="warning"
                              disabled={isUpdatingStatus}
                              onClick={() =>
                                onChangeParticipantStatus!(
                                  appointment,
                                  participant,
                                  'NO_SHOW'
                                )
                              }
                            >
                              Faltou
                            </Button>
                          )}
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            disabled={isUpdatingStatus}
                            onClick={() =>
                              onChangeParticipantStatus!(
                                appointment,
                                participant,
                                'CANCELLED'
                              )
                            }
                          >
                            Cancelar
                          </Button>
                        </Stack>
                      )}

                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        spacing={1}
                        sx={{
                          mt: 1,
                          pt: 1,
                          borderTop: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Chip
                          label={
                            participant.receivable
                              ? `${pFin.label} • ${formatCurrency(
                                  participant.receivable.amount
                                )}`
                              : pFin.label
                          }
                          color={pFin.color}
                          variant="outlined"
                          size="small"
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        />
                        {participant.receivable ? (
                          <Button
                            size="small"
                            variant="text"
                            endIcon={<OpenInNewIcon fontSize="small" />}
                            onClick={() =>
                              onOpenReceivable(participant.receivable!.id)
                            }
                          >
                            Abrir conta
                          </Button>
                        ) : (
                          canCreateReceivable &&
                          !hasSeriesBilling && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<ReceiptLongIcon fontSize="small" />}
                              onClick={() =>
                                onCreateReceivable(appointment, participant)
                              }
                            >
                              Gerar conta
                            </Button>
                          )
                        )}
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            </Box>
          )}

          {series && (
            <Box
              sx={{
                p: 1.75,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
              }}
            >
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                spacing={1}
                sx={{ mb: 0.75 }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <EventRepeatIcon fontSize="small" color="primary" />
                  <Typography variant="subtitle2" fontWeight={600}>
                    Série recorrente
                  </Typography>
                </Stack>
                {appointment.seriesOccurrenceIndex && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Sessão ${appointment.seriesOccurrenceIndex}/${series.plannedOccurrences}`}
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  />
                )}
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {formatSeriesRuleSummary(series)}
              </Typography>
              {canManageAppointments && onExtendSeries && (
                <Box sx={{ mt: 1.25 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<EventRepeatIcon />}
                    onClick={() => onExtendSeries(appointment)}
                    fullWidth
                  >
                    Estender série
                  </Button>
                </Box>
              )}
            </Box>
          )}

          {appointment.notes && (
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={600}
                sx={{ display: 'block', mb: 0.5 }}
              >
                Observações
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {appointment.notes}
              </Typography>
            </Box>
          )}

          {appointment.status === 'CANCELLED' && appointment.cancelReason && (
            <Alert severity="info">
              <Typography variant="body2">
                <strong>Motivo do cancelamento:</strong>{' '}
                {appointment.cancelReason}
              </Typography>
            </Alert>
          )}

          {canManageAppointments && appointment.status !== 'CANCELLED' && (
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                fontWeight={600}
                sx={{ display: 'block', mb: 1 }}
              >
                Atualizar status
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {appointment.status === 'SCHEDULED' && (
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={isUpdatingStatus}
                    onClick={() => onChangeStatus(appointment, 'CONFIRMED')}
                  >
                    Confirmar
                  </Button>
                )}
                {appointment.status !== 'COMPLETED' && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="success"
                    startIcon={<CheckCircleOutlineIcon />}
                    disabled={isUpdatingStatus}
                    onClick={() => onChangeStatus(appointment, 'COMPLETED')}
                  >
                    Concluir
                  </Button>
                )}
                {hasStarted && appointment.status !== 'NO_SHOW' && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="warning"
                    startIcon={<EventBusyIcon />}
                    disabled={isUpdatingStatus}
                    onClick={() => onChangeStatus(appointment, 'NO_SHOW')}
                  >
                    Faltou
                  </Button>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  startIcon={<CancelOutlinedIcon />}
                  disabled={isUpdatingStatus}
                  onClick={() => setCancelDialogOpen(true)}
                >
                  Cancelar
                </Button>
              </Stack>
            </Box>
          )}

          <Divider />

          <Box>
            <Typography
              variant="subtitle2"
              fontWeight={600}
              sx={{ mb: 1.25 }}
            >
              Financeiro
            </Typography>

            {isMultiCustomer ? (
              <Box
                sx={{
                  p: 1.75,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  spacing={1}
                >
                  <Typography variant="body2" fontWeight={600}>
                    Cobranças individuais por participante
                  </Typography>
                  <Chip
                    label={financialBadge.label}
                    color={financialBadge.color}
                    size="small"
                  />
                </Stack>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mt: 0.75 }}
                >
                  Cada cliente possui sua própria conta a receber vinculada na
                  seção de participantes acima.
                </Typography>
              </Box>
            ) : appointment.receivable ? (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 1 }}
                >
                  <Typography variant="body2" fontWeight={600}>
                    Conta a receber vinculada
                  </Typography>
                  <Chip
                    label={financialBadge.label}
                    color={financialBadge.color}
                    size="small"
                  />
                </Stack>
                <Typography
                  variant="h6"
                  fontWeight={700}
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCurrency(appointment.receivable.amount)}
                </Typography>
                {appointment.receivable.receivedAmount > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    Recebido:{' '}
                    {formatCurrency(appointment.receivable.receivedAmount)}
                  </Typography>
                )}
                <Box sx={{ mt: 1.5 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    endIcon={<OpenInNewIcon />}
                    onClick={() => onOpenReceivable(appointment.receivable!.id)}
                    fullWidth
                  >
                    Abrir conta a receber
                  </Button>
                </Box>
              </Box>
            ) : series?.receivable ? (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 1 }}
                >
                  <Typography variant="body2" fontWeight={600}>
                    Pacote da série ({series.plannedOccurrences} sessões)
                  </Typography>
                  <Chip
                    label={financialBadge.label}
                    color={financialBadge.color}
                    size="small"
                  />
                </Stack>
                <Typography
                  variant="h6"
                  fontWeight={700}
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCurrency(series.receivable.amount)}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block' }}
                >
                  {series.receivable.totalInstallments > 1
                    ? `${series.receivable.totalInstallments} parcelas`
                    : 'Parcela única'}
                  {series.receivable.receivedAmount > 0
                    ? ` • Recebido: ${formatCurrency(series.receivable.receivedAmount)}`
                    : ''}
                </Typography>
                <Box sx={{ mt: 1.5 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    endIcon={<OpenInNewIcon />}
                    onClick={() => onOpenReceivable(series.receivable!.id)}
                    fullWidth
                  >
                    Abrir conta do pacote
                  </Button>
                </Box>
              </Box>
            ) : series?.accountRecurrence ? (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ mb: 1 }}
                >
                  <Typography variant="body2" fontWeight={600}>
                    Cobrança periódica da série
                  </Typography>
                  <Chip
                    label={
                      series.accountRecurrence.status === 'CANCELLED'
                        ? 'Cancelada'
                        : SERIES_RECURRENCE_FREQUENCY_LABELS[
                            series.accountRecurrence.frequency
                          ]
                    }
                    color={
                      series.accountRecurrence.status === 'CANCELLED'
                        ? 'default'
                        : 'info'
                    }
                    size="small"
                  />
                </Stack>
                <Typography
                  variant="h6"
                  fontWeight={700}
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatCurrency(series.accountRecurrence.amount)}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block' }}
                >
                  Início em{' '}
                  {series.accountRecurrence.startDueDate
                    .slice(0, 10)
                    .split('-')
                    .reverse()
                    .join('/')}
                </Typography>
                {onOpenReceivablesList && (
                  <Box sx={{ mt: 1.5 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      endIcon={<OpenInNewIcon />}
                      onClick={onOpenReceivablesList}
                      fullWidth
                    >
                      Ver cobranças em Contas a Receber
                    </Button>
                  </Box>
                )}
              </Box>
            ) : (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mb: canGenerateReceivableNow ? 1.5 : 0 }}
                >
                  {series
                    ? 'Nenhuma cobrança vinculada a esta série ou sessão.'
                    : 'Nenhuma conta a receber vinculada a este agendamento.'}
                </Typography>
                {canGenerateReceivableNow &&
                  (series && onCreateSeriesReceivable ? (
                    <Stack spacing={1}>
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<ReceiptLongIcon />}
                        onClick={() =>
                          onCreateSeriesReceivable(
                            appointment,
                            'PERIODIC_RECURRENCE'
                          )
                        }
                        fullWidth
                      >
                        Gerar cobrança periódica da série
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<ReceiptLongIcon />}
                        onClick={() =>
                          onCreateSeriesReceivable(
                            appointment,
                            'SINGLE_PACKAGE'
                          )
                        }
                        fullWidth
                      >
                        Gerar pacote único da série
                      </Button>
                      <Button
                        variant="text"
                        size="small"
                        onClick={() => onCreateReceivable(appointment)}
                        fullWidth
                      >
                        Gerar conta avulsa (só esta sessão)
                      </Button>
                    </Stack>
                  ) : (
                    <Button
                      variant="contained"
                      startIcon={<ReceiptLongIcon />}
                      onClick={() => onCreateReceivable(appointment)}
                      fullWidth
                    >
                      Gerar conta a receber
                    </Button>
                  ))}
              </Box>
            )}
          </Box>
        </Stack>
      </Box>

      {canManageAppointments && (
        <Box
          sx={{
            px: 2.5,
            py: 1.5,
            borderTop: '1px solid',
            borderColor: 'divider',
            pb: isMobile ? 'calc(16px + env(safe-area-inset-bottom))' : 1.5,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Stack direction="row" spacing={1}>
            {isInactive ? (
              <Button
                variant="outlined"
                size="small"
                onClick={() => onRescheduleAsNew(appointment)}
              >
                Remarcar em novo horário
              </Button>
            ) : (
              <Button
                variant="outlined"
                size="small"
                onClick={() => onEdit(appointment)}
              >
                Editar / Remarcar
              </Button>
            )}
          </Stack>
        </Box>
      )}
    </Box>
  );

  return (
    <>
      {isMobile ? (
        <Dialog
          open={open}
          onClose={onClose}
          fullScreen
          PaperProps={{ sx: { borderRadius: 0 } }}
        >
          {content}
        </Dialog>
      ) : (
        <Drawer
          anchor="right"
          open={open}
          onClose={onClose}
          PaperProps={{ sx: { width: 390 } }}
        >
          {content}
        </Drawer>
      )}

      <Dialog
        open={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Cancelar agendamento</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {hasAnyBilling && (
              <Alert severity="warning">
                {appointment.receivable ? (
                  <>
                    Este agendamento possui uma conta a receber vinculada
                    (Status: <strong>{financialBadge.label}</strong>).
                  </>
                ) : series?.receivable ? (
                  <>
                    Esta série possui uma conta de pacote vinculada (Status:{' '}
                    <strong>{financialBadge.label}</strong>).
                  </>
                ) : (
                  <>
                    Esta série possui uma cobrança periódica vinculada no
                    financeiro.
                  </>
                )}{' '}
                O cancelamento na Agenda{' '}
                <strong>não excluirá nem alterará</strong> os lançamentos ou
                recorrências financeiras.
                <Box sx={{ mt: 1 }}>
                  <Button
                    size="small"
                    color="inherit"
                    endIcon={<OpenInNewIcon />}
                    onClick={() => {
                      setCancelDialogOpen(false);
                      if (appointment.receivable) {
                        onOpenReceivable(appointment.receivable.id);
                      } else if (series?.receivable) {
                        onOpenReceivable(series.receivable.id);
                      } else {
                        onOpenReceivablesList?.();
                      }
                    }}
                  >
                    Abrir financeiro vinculado
                  </Button>
                </Box>
              </Alert>
            )}

            {series && (
              <Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  fontWeight={600}
                  sx={{ display: 'block', mb: 0.5 }}
                >
                  Escopo do cancelamento
                </Typography>
                <RadioGroup
                  value={cancelScope}
                  onChange={e =>
                    setCancelScope(e.target.value as AppointmentMutationScope)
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
                    label="Esta e as próximas sessões em aberto"
                  />
                </RadioGroup>
              </Box>
            )}

            <Typography variant="body2" color="text.secondary">
              O(s) horário(s) cancelado(s) ficará(ão) disponível(is) novamente
              na agenda.
            </Typography>

            <TextField
              label="Motivo do cancelamento (opcional)"
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              multiline
              minRows={2}
              fullWidth
              sx={
                isMobile
                  ? { '& textarea': { fontSize: '16px' } }
                  : undefined
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelDialogOpen(false)}>Voltar</Button>
          <Button
            color="error"
            variant="contained"
            onClick={handleConfirmCancel}
            disabled={isUpdatingStatus}
          >
            Confirmar cancelamento
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
