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
  IconButton,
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
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import {
  APPOINTMENT_STATUS_COLORS,
  APPOINTMENT_STATUS_LABELS,
  getFinancialBadge,
  isActiveAppointmentStatus,
  type Appointment,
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
  onChangeStatus: (
    appointment: Appointment,
    status: AppointmentStatus,
    cancelReason?: string
  ) => void;
  onCreateReceivable: (appointment: Appointment) => void;
  onOpenReceivable: (receivableId: string) => void;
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
  onChangeStatus,
  onCreateReceivable,
  onOpenReceivable,
}: Readonly<AppointmentDetailDrawerProps>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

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

  const financialBadge = getFinancialBadge(appointment.receivable);
  const isInactive = !isActiveAppointmentStatus(appointment.status);
  const hasStarted = startDate.getTime() <= Date.now();
  const canGenerateReceivableNow =
    canCreateReceivable && !appointment.receivable;

  const handleConfirmCancel = () => {
    onChangeStatus(
      appointment,
      'CANCELLED',
      cancelReason.trim() || undefined
    );
    setCancelReason('');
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
              {appointment.customer.name}
            </Typography>
            <Chip
              label={APPOINTMENT_STATUS_LABELS[appointment.status]}
              color={APPOINTMENT_STATUS_COLORS[appointment.status]}
              size="small"
            />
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
          {(appointment.customer.phone || appointment.customer.email) && (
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

            {appointment.receivable ? (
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
                  Nenhuma conta a receber vinculada a este agendamento.
                </Typography>
                {canGenerateReceivableNow && (
                  <Button
                    variant="contained"
                    startIcon={<ReceiptLongIcon />}
                    onClick={() => onCreateReceivable(appointment)}
                    fullWidth
                  >
                    Gerar conta a receber
                  </Button>
                )}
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
            {appointment.receivable && (
              <Alert severity="warning">
                Este agendamento possui uma conta a receber vinculada (Status:{' '}
                <strong>{financialBadge.label}</strong>). O cancelamento do
                agendamento <strong>não excluirá nem alterará</strong> o
                lançamento financeiro.
                <Box sx={{ mt: 1 }}>
                  <Button
                    size="small"
                    color="inherit"
                    endIcon={<OpenInNewIcon />}
                    onClick={() => {
                      setCancelDialogOpen(false);
                      onOpenReceivable(appointment.receivable!.id);
                    }}
                  >
                    Abrir conta vinculada
                  </Button>
                </Box>
              </Alert>
            )}

            <Typography variant="body2" color="text.secondary">
              O horário ficará disponível novamente na agenda após o
              cancelamento.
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
