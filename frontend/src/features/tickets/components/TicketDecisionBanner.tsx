import { Box, Typography } from '@mui/material';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import CancelOutlined from '@mui/icons-material/CancelOutlined';
import {
  TICKET_DECISION_LABELS,
  TICKET_REASON_LABELS,
  formatTicketDateTime,
  type SupportTicketDecision,
  type SupportTicketDecisionReason,
} from '../types';

interface TicketDecisionBannerProps {
  decision: SupportTicketDecision;
  decisionReason: SupportTicketDecisionReason | null;
  closedAt: string | null;
}

export function TicketDecisionBanner({
  decision,
  decisionReason,
  closedAt,
}: Readonly<TicketDecisionBannerProps>) {
  const isAccepted = decision === 'ACCEPTED';
  const isCancelled = decision === 'CANCELLED';

  return (
    <Box
      role="status"
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 3,
        border: 1,
        borderColor: isCancelled
          ? 'divider'
          : isAccepted
            ? 'success.main'
            : 'error.main',
        bgcolor: isCancelled
          ? 'action.hover'
          : isAccepted
            ? 'success.lighter'
            : 'error.lighter',
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1.5,
      }}
    >
      {isAccepted ? (
        <CheckCircleOutline color="success" sx={{ mt: 0.25, flexShrink: 0 }} />
      ) : (
        <CancelOutlined
          color={isCancelled ? 'action' : 'error'}
          sx={{ mt: 0.25, flexShrink: 0 }}
        />
      )}
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" fontWeight={700}>
          Ticket encerrado — {TICKET_DECISION_LABELS[decision]}
        </Typography>
        {decisionReason && decisionReason !== 'CANCELLED_BY_USER' && (
          <Typography variant="body2" sx={{ mt: 0.25 }}>
            Motivo: <strong>{TICKET_REASON_LABELS[decisionReason]}</strong>
          </Typography>
        )}
        {closedAt && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ mt: 0.5, display: 'block' }}
          >
            {isCancelled ? 'Encerrado em' : 'Decisão registrada em'}{' '}
            {formatTicketDateTime(closedAt)}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
