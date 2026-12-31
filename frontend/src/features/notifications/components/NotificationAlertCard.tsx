import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import PayableIcon from '@mui/icons-material/Payments';
import ReceivableIcon from '@mui/icons-material/RequestQuote';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import RefreshIcon from '@mui/icons-material/Refresh';
import AddIcon from '@mui/icons-material/Add';
import { formatLocalDate } from '@/shared/utils/dateUtils';
import { formatCurrency } from '@/shared/utils/currencyUtils';
import { CalendarColorDot } from '@/features/integrations/components/CalendarColorDot';
import { normalizeGoogleCalendarColor } from '@/features/integrations/utils/googleCalendarColors';
import { formatReminderOffset } from '@/features/integrations/components/ReminderOffsetsSelector';
import type { DueAlertItem } from '../types';
import {
  formatInstallmentBadge,
  formatRelativeDueLabel,
  getAlertUrgencyGroup,
  isAlertEligibleForCalendarSync,
} from '../utils/alertPresentation';

interface NotificationAlertCardProps {
  alert: DueAlertItem;
  canRegisterPayment: boolean;
  isMobile: boolean;
  calendarActive?: boolean;
  calendarName?: string | null;
  calendarColor?: string | null;
  calendarSyncing?: boolean;
  retryingReminderId?: string | null;
  onRegisterPayment: (alert: DueAlertItem) => void;
  onViewAccount: (alert: DueAlertItem) => void;
  onSyncToCalendar?: (alert: DueAlertItem) => void;
  onRetryCalendarReminder?: (reminderId: string) => void;
}

const getTagChipStyles = (
  color: string | null | undefined
): Record<string, unknown> => {
  if (!color) {
    return {
      bgcolor: 'action.hover',
      color: 'text.secondary',
      borderColor: 'divider',
    };
  }

  return {
    bgcolor: alpha(color, 0.14),
    color,
    borderColor: alpha(color, 0.34),
  };
};

export function NotificationAlertCard({
  alert,
  canRegisterPayment,
  isMobile,
  calendarActive = false,
  calendarName,
  calendarColor,
  calendarSyncing = false,
  retryingReminderId = null,
  onRegisterPayment,
  onViewAccount,
  onSyncToCalendar,
  onRetryCalendarReminder,
}: NotificationAlertCardProps) {
  const urgencyGroup = getAlertUrgencyGroup(alert);
  const isPayable = alert.accountType === 'PAYABLE';
  const settledAmount = isPayable
    ? (alert.paidAmount ?? 0)
    : (alert.receivedAmount ?? 0);
  const isPartial = alert.status === 'PARTIAL' && settledAmount > 0;
  const relativeDueLabel = formatRelativeDueLabel(alert.daysUntilDue);
  const installmentLabel = formatInstallmentBadge(
    alert.installmentNumber,
    alert.totalInstallments
  );
  const resolvedCalendarColor = normalizeGoogleCalendarColor(calendarColor);
  const reminder = calendarActive ? alert.calendarReminder : null;
  const isSynced = reminder?.syncStatus === 'SYNCED';
  const isFailed = reminder?.syncStatus === 'FAILED';
  const isEligibleForSync =
    calendarActive && isAlertEligibleForCalendarSync(alert);
  const isRetrying = Boolean(reminder && retryingReminderId === reminder.id);

  const syncedTooltip =
    reminder && calendarName
      ? `${calendarName} (${reminder.offsetsMinutes.map(formatReminderOffset).join(', ')} às ${reminder.reminderHour})`
      : calendarName || 'Sincronizado no Google Calendar';

  const accentColor =
    urgencyGroup === 'overdue'
      ? 'error.main'
      : urgencyGroup === 'dueToday'
        ? 'warning.main'
        : 'primary.light';

  const urgencyTextColor =
    urgencyGroup === 'overdue'
      ? 'error.main'
      : urgencyGroup === 'dueToday'
        ? 'warning.dark'
        : 'text.secondary';

  const primaryActionLabel = isPayable ? 'Pagar' : 'Receber';

  return (
    <Box
      component="article"
      data-testid={`notification-alert-card-${alert.installmentId}`}
      sx={{
        position: 'relative',
        border: 1,
        borderColor: 'divider',
        borderLeftWidth: 3,
        borderLeftColor: accentColor,
        borderRadius: 2,
        bgcolor: 'background.paper',
        p: 1.5,
        transition: 'border-color 150ms ease, background-color 150ms ease',
        '&:hover': {
          borderColor: 'text.disabled',
          borderLeftColor: accentColor,
        },
      }}
    >
      <Stack spacing={1}>
        <Stack
          direction="row"
          spacing={1}
          justifyContent="space-between"
          alignItems="flex-start"
        >
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            minWidth={0}
          >
            {isPayable ? (
              <PayableIcon
                sx={{ fontSize: 18, color: 'error.main', flexShrink: 0 }}
              />
            ) : (
              <ReceivableIcon
                sx={{ fontSize: 18, color: 'success.main', flexShrink: 0 }}
              />
            )}
            <Typography
              variant="body2"
              fontWeight={700}
              noWrap
              title={alert.counterpartyName}
              sx={{ color: 'text.primary' }}
            >
              {alert.counterpartyName}
            </Typography>
          </Stack>

          <Typography
            variant="body2"
            fontWeight={700}
            sx={{
              color: isPayable ? 'text.primary' : 'success.dark',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {formatCurrency(alert.pendingAmount)}
          </Typography>
        </Stack>

        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
        >
          <Typography
            variant="caption"
            fontWeight={600}
            sx={{ color: urgencyTextColor }}
          >
            {relativeDueLabel}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            ({formatLocalDate(alert.dueDate)})
          </Typography>
          <Typography variant="caption" color="text.disabled">
            •
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {installmentLabel}
          </Typography>
        </Stack>

        {isPartial && (
          <Typography
            variant="caption"
            sx={{
              color: 'info.dark',
              bgcolor: theme => alpha(theme.palette.info.main, 0.1),
              px: 0.75,
              py: 0.25,
              borderRadius: 1,
              alignSelf: 'flex-start',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 500,
            }}
          >
            Parcial • {formatCurrency(settledAmount)} já{' '}
            {isPayable ? 'pago' : 'recebido'}
          </Typography>
        )}

        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
        >
          <Typography variant="caption" color="text.secondary" fontWeight={500}>
            {isPayable ? 'A pagar' : 'A receber'}
          </Typography>
          {alert.categoryName && (
            <>
              <Typography variant="caption" color="text.disabled">
                •
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ maxWidth: 160 }}
              >
                {alert.categoryName}
              </Typography>
            </>
          )}
          {alert.tags.slice(0, 2).map(tag => (
            <Chip
              key={tag.id}
              size="small"
              variant="outlined"
              label={tag.name}
              sx={{
                height: 20,
                '& .MuiChip-label': { px: 0.75, fontSize: '0.6875rem' },
                ...getTagChipStyles(tag.color),
              }}
            />
          ))}
          {alert.tags.length > 2 && (
            <Chip
              size="small"
              variant="outlined"
              label={`+${alert.tags.length - 2}`}
              sx={{
                height: 20,
                bgcolor: 'action.hover',
                '& .MuiChip-label': { px: 0.75, fontSize: '0.6875rem' },
              }}
            />
          )}
          {calendarActive && isSynced && (
            <Tooltip title={isMobile ? '' : syncedTooltip}>
              <Chip
                size="small"
                variant="outlined"
                icon={
                  resolvedCalendarColor ? (
                    <CalendarColorDot
                      color={resolvedCalendarColor}
                      size={7}
                      sx={{ ml: 0.6, mr: -0.25 }}
                    />
                  ) : (
                    <EventAvailableIcon sx={{ fontSize: 13 }} />
                  )
                }
                label="Na agenda"
                color={resolvedCalendarColor ? undefined : 'success'}
                aria-label={`Na agenda ${calendarName || 'Google Calendar'}`}
                sx={{
                  height: 20,
                  ml: 'auto',
                  fontWeight: 600,
                  '& .MuiChip-label': { px: 0.75, fontSize: '0.6875rem' },
                  ...(resolvedCalendarColor
                    ? {
                        color: 'text.primary',
                        borderColor: alpha(resolvedCalendarColor, 0.45),
                        bgcolor: alpha(resolvedCalendarColor, 0.12),
                      }
                    : undefined),
                }}
              />
            </Tooltip>
          )}
          {calendarActive && isFailed && (
            <Tooltip
              title={
                isMobile
                  ? ''
                  : reminder?.lastError ||
                    'Falha ao sincronizar com o Google Calendar'
              }
            >
              <Chip
                size="small"
                variant="outlined"
                color="error"
                icon={<EventBusyIcon sx={{ fontSize: 13 }} />}
                label="Erro agenda"
                sx={{
                  height: 20,
                  ml: 'auto',
                  fontWeight: 600,
                  '& .MuiChip-label': { px: 0.75, fontSize: '0.6875rem' },
                }}
              />
            </Tooltip>
          )}
        </Stack>

        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{ pt: 0.5 }}
        >
          {canRegisterPayment && (
            <Button
              size={isMobile ? 'medium' : 'small'}
              variant="contained"
              color={isPayable ? 'error' : 'success'}
              onClick={() => onRegisterPayment(alert)}
              sx={{
                flex: isMobile ? 1 : undefined,
                minHeight: isMobile ? 44 : 34,
                fontWeight: 600,
              }}
            >
              {primaryActionLabel}
            </Button>
          )}
          <Button
            size={isMobile ? 'medium' : 'small'}
            variant="outlined"
            color="inherit"
            endIcon={<OpenInNewIcon sx={{ fontSize: 15 }} />}
            onClick={() => onViewAccount(alert)}
            sx={{
              flex: isMobile && !canRegisterPayment ? 1 : undefined,
              minHeight: isMobile ? 44 : 34,
              borderColor: 'divider',
              color: 'text.primary',
            }}
          >
            Ver conta
          </Button>
          {isEligibleForSync && onSyncToCalendar && (
            <Button
              size={isMobile ? 'medium' : 'small'}
              variant={canRegisterPayment ? 'text' : 'outlined'}
              color="primary"
              disabled={calendarSyncing}
              startIcon={
                calendarSyncing ? (
                  <CircularProgress size={14} color="inherit" />
                ) : (
                  <AddIcon sx={{ fontSize: 16 }} />
                )
              }
              onClick={() => onSyncToCalendar(alert)}
              sx={{
                ml: !isMobile ? 'auto' : undefined,
                flex: isMobile && !canRegisterPayment ? 1 : undefined,
                minHeight: isMobile ? 44 : 34,
                fontWeight: 600,
                textTransform: 'none',
              }}
            >
              {calendarSyncing ? 'Sincronizando...' : 'Agenda'}
            </Button>
          )}
          {calendarActive &&
            isFailed &&
            reminder &&
            onRetryCalendarReminder && (
              <Button
                size={isMobile ? 'medium' : 'small'}
                variant="outlined"
                color="error"
                disabled={isRetrying}
                startIcon={
                  isRetrying ? (
                    <CircularProgress size={14} color="inherit" />
                  ) : (
                    <RefreshIcon sx={{ fontSize: 16 }} />
                  )
                }
                onClick={() => onRetryCalendarReminder(reminder.id)}
                sx={{
                  ml: !isMobile ? 'auto' : undefined,
                  minHeight: isMobile ? 44 : 34,
                  fontWeight: 600,
                  textTransform: 'none',
                }}
              >
                Reenviar
              </Button>
            )}
        </Stack>
      </Stack>
    </Box>
  );
}
