import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Grid,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { CloseTicketDialog } from '../components/CloseTicketDialog';
import { TicketContextCard } from '../components/TicketContextCard';
import { TicketDecisionBanner } from '../components/TicketDecisionBanner';
import { TicketProtocolStepper } from '../components/TicketProtocolStepper';
import { TicketStatusChip, TicketTypeChip } from '../components/TicketBadges';
import { TicketTimeline } from '../components/TicketTimeline';
import { useMyTicketDetail, useReplyTicket } from '../hooks/useTickets';

export function TicketDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: ticket, isLoading, isError, refetch } = useMyTicketDetail(id);
  const replyMutation = useReplyTicket(id);

  const [replyContent, setReplyContent] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);

  const handleReplySubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = replyContent.trim();

    if (!trimmed) {
      setFormError('Escreva sua réplica antes de enviar.');
      return;
    }

    setFormError(null);
    try {
      await replyMutation.mutateAsync({ content: trimmed });
      setReplyContent('');
    } catch (error: any) {
      const apiMessage = error?.response?.data?.message;
      setFormError(
        Array.isArray(apiMessage)
          ? apiMessage.join(' ')
          : apiMessage || 'Não foi possível enviar sua réplica.'
      );
    }
  };

  if (isLoading) {
    return (
      <Stack spacing={2} sx={{ maxWidth: 1120, mx: 'auto' }}>
        <Skeleton variant="rounded" height={40} width={220} />
        <Skeleton variant="rounded" height={88} sx={{ borderRadius: 3 }} />
        <Skeleton variant="rounded" height={240} sx={{ borderRadius: 3 }} />
      </Stack>
    );
  }

  if (isError || !ticket) {
    return (
      <Box sx={{ maxWidth: 720, mx: 'auto', mt: 2 }}>
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          }
          sx={{ mb: 2 }}
        >
          Não foi possível carregar os detalhes deste ticket.
        </Alert>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate('/tickets')}
          sx={{ minHeight: 44 }}
        >
          Voltar para Meus Tickets
        </Button>
      </Box>
    );
  }

  const canReply = ticket.status === 'WAITING_USER_REPLY';
  const canClose = ticket.status !== 'CLOSED';

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Button
        startIcon={<ArrowBack />}
        onClick={() => navigate('/tickets')}
        sx={{ mb: 1.5, minHeight: 44, px: 1 }}
      >
        Voltar para Meus Tickets
      </Button>

      <Box
        sx={{
          mb: 2.5,
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'flex-start' },
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            sx={{ mb: 1 }}
          >
            <Typography variant="subtitle1" fontWeight={700} color="primary">
              {ticket.protocolCode}
            </Typography>
            <TicketTypeChip type={ticket.type} />
            <TicketStatusChip status={ticket.status} audience="user" />
          </Stack>
          <Typography variant="h4" component="h1" fontWeight={700}>
            {ticket.subject}
          </Typography>
        </Box>

        {canClose && (
          <Button
            variant="outlined"
            color="inherit"
            onClick={() => setCloseDialogOpen(true)}
            sx={{
              minHeight: 44,
              flexShrink: 0,
              borderColor: 'divider',
              color: 'text.secondary',
              '&:hover': {
                borderColor: 'text.primary',
                color: 'text.primary',
              },
            }}
          >
            Encerrar ticket
          </Button>
        )}
      </Box>

      <Box sx={{ mb: 2.5 }}>
        <TicketProtocolStepper
          status={ticket.status}
          entries={ticket.entries}
        />
      </Box>

      <Grid container spacing={2.5} direction={{ xs: 'column-reverse', md: 'row' }}>
        <Grid item xs={12} md={8}>
          <Stack spacing={2.5}>
            {ticket.status === 'CLOSED' && ticket.decision && (
              <TicketDecisionBanner
                decision={ticket.decision}
                decisionReason={ticket.decisionReason}
                closedAt={ticket.closedAt}
              />
            )}

            <TicketTimeline entries={ticket.entries} />

            {canReply ? (
              <Paper
                component="form"
                onSubmit={handleReplySubmit}
                variant="outlined"
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  borderRadius: 3,
                  borderColor: 'warning.main',
                }}
              >
                <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                  3. Sua réplica (1 envio disponível)
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mb: 2 }}
                >
                  A equipe solicitou esclarecimento. Envie sua réplica com os
                  detalhes necessários; após isso, o administrador enviará a
                  tréplica final e encerrará o protocolo.
                </Typography>

                {formError && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    {formError}
                  </Alert>
                )}

                <TextField
                  label="Texto da réplica"
                  placeholder="Responda ao pedido de esclarecimento"
                  value={replyContent}
                  onChange={e => setReplyContent(e.target.value)}
                  required
                  fullWidth
                  multiline
                  minRows={4}
                  inputProps={{ maxLength: 5000 }}
                  sx={{
                    mb: 2,
                    '& .MuiInputBase-input': {
                      fontSize: { xs: '16px', md: '0.95rem' },
                    },
                  }}
                />

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={replyMutation.isPending}
                    sx={{ minHeight: 44, width: { xs: '100%', sm: 'auto' } }}
                  >
                    {replyMutation.isPending ? 'Enviando...' : 'Enviar réplica'}
                  </Button>
                </Box>
              </Paper>
            ) : ticket.status !== 'CLOSED' ? (
              <Alert severity="info" sx={{ borderRadius: 2 }}>
                {ticket.status === 'OPEN'
                  ? 'Aguardando a primeira resposta do administrador. Este protocolo não funciona como chat aberto.'
                  : 'Sua réplica foi registrada. Aguardando a tréplica e decisão final do administrador.'}
              </Alert>
            ) : null}
          </Stack>
        </Grid>

        <Grid item xs={12} md={4}>
          <TicketContextCard ticket={ticket} />
        </Grid>
      </Grid>

      <CloseTicketDialog
        open={closeDialogOpen}
        ticketId={ticket.id}
        protocolCode={ticket.protocolCode}
        onClose={() => setCloseDialogOpen(false)}
      />
    </Box>
  );
}
