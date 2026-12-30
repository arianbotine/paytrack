import { Chip } from '@mui/material';
import BugReportOutlined from '@mui/icons-material/BugReportOutlined';
import LightbulbOutlined from '@mui/icons-material/LightbulbOutlined';
import ChatBubbleOutline from '@mui/icons-material/ChatBubbleOutline';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import {
  ADMIN_TICKET_STATUS_LABELS,
  TICKET_DECISION_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
  type SupportTicketDecision,
  type SupportTicketStatus,
  type SupportTicketType,
} from '../types';

export function TicketTypeChip({ type }: Readonly<{ type: SupportTicketType }>) {
  const icon =
    type === 'BUG' ? (
      <BugReportOutlined fontSize="small" />
    ) : type === 'IMPROVEMENT' ? (
      <LightbulbOutlined fontSize="small" />
    ) : (
      <ChatBubbleOutline fontSize="small" />
    );

  const color =
    type === 'BUG'
      ? 'error'
      : type === 'IMPROVEMENT'
        ? 'primary'
        : 'default';

  return (
    <Chip
      size="small"
      variant="outlined"
      color={color}
      icon={icon}
      label={TICKET_TYPE_LABELS[type]}
      sx={{ fontWeight: 500 }}
    />
  );
}

export function TicketStatusChip({
  status,
  audience = 'user',
}: Readonly<{
  status: SupportTicketStatus;
  audience?: 'user' | 'admin';
}>) {
  const labels =
    audience === 'admin' ? ADMIN_TICKET_STATUS_LABELS : TICKET_STATUS_LABELS;

  const isActionNeeded =
    (audience === 'user' && status === 'WAITING_USER_REPLY') ||
    (audience === 'admin' &&
      (status === 'OPEN' || status === 'WAITING_ADMIN_FINAL'));

  const color =
    status === 'CLOSED'
      ? 'default'
      : isActionNeeded
        ? 'warning'
        : 'info';

  return (
    <Chip
      size="small"
      color={color}
      variant={isActionNeeded ? 'filled' : 'outlined'}
      label={labels[status]}
      sx={{ fontWeight: 600 }}
    />
  );
}

export function TicketDecisionChip({
  decision,
}: Readonly<{ decision: SupportTicketDecision }>) {
  const isAccepted = decision === 'ACCEPTED';
  const isCancelled = decision === 'CANCELLED';

  return (
    <Chip
      size="small"
      color={isCancelled ? 'default' : isAccepted ? 'success' : 'error'}
      variant="outlined"
      icon={
        isAccepted ? (
          <CheckCircleOutline fontSize="small" />
        ) : (
          <CancelOutlined fontSize="small" />
        )
      }
      label={TICKET_DECISION_LABELS[decision]}
      sx={{ fontWeight: 600 }}
    />
  );
}
