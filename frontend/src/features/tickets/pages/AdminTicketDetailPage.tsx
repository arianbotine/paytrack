import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { TicketContextCard } from '../components/TicketContextCard';
import { TicketDecisionBanner } from '../components/TicketDecisionBanner';
import { TicketProtocolStepper } from '../components/TicketProtocolStepper';
import { TicketStatusChip, TicketTypeChip } from '../components/TicketBadges';
import { TicketTimeline } from '../components/TicketTimeline';
import {
  useAdminFinalResponseTicket,
  useAdminRespondTicket,
  useAdminTicketDetail,
} from '../hooks/useTickets';
import {
  DECISION_REASONS_MAP,
  TICKET_REASON_LABELS,
  type AdminFinalDecisionAction,
  type AdminFirstResponseAction,
  type SupportTicketDecisionReason,
} from '../types';

export function AdminTicketDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: ticket, isLoading, isError, refetch } = useAdminTicketDetail(id);
  const respondMutation = useAdminRespondTicket(id);
  const finalMutation = useAdminFinalResponseTicket(id);

  const [firstAction, setFirstAction] = useState<AdminFirstResponseAction>(
    'REQUEST_CLARIFICATION'
  );
  const [finalAction, setFinalAction] =
    useState<AdminFinalDecisionAction>('ACCEPT');
  const [decisionReason, setDecisionReason] = useState<
    SupportTicketDecisionReason | ''
  >('');
  const [content, setContent] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isFirstResponse = ticket?.status === 'OPEN';
  const isFinalResponse = ticket?.status === 'WAITING_ADMIN_FINAL';
  const isPending = respondMutation.isPending || finalMutation.isPending;

  const activeDecision = (() => {
    if (isFirstResponse) {
      if (firstAction === 'ACCEPT') return 'ACCEPTED' as const;
      if (firstAction === 'REJECT') return 'REJECTED' as const;
      return null;
    }
    if (isFinalResponse) {
      return finalAction === 'ACCEPT'
        ? ('ACCEPTED' as const)
        : ('REJECTED' as const);
    }
    return null;
  })();

  const availableReasons = activeDecision
    ? DECISION_REASONS_MAP[activeDecision]
    : [];

  const handleFirstActionChange = (
    _: React.MouseEvent<HTMLElement>,
    next: AdminFirstResponseAction | null
  ) => {
    if (!next) return;
    setFirstAction(next);
    setDecisionReason('');
    setFormError(null);
  };

  const handleFinalActionChange = (
    _: React.MouseEvent<HTMLElement>,
    next: AdminFinalDecisionAction | null
  ) => {
    if (!next) return;
    setFinalAction(next);
    setDecisionReason('');
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = content.trim();

    if (!trimmed) {
      setFormError('Escreva a mensagem antes de enviar.');
      return;
    }

    if (activeDecision && !decisionReason) {
      setFormError('Selecione o motivo da decisão.');
      return;
    }

    setFormError(null);

    try {
      if (isFirstResponse) {
        await respondMutation.mutateAsync({
          action: firstAction,
          content: trimmed,
          decisionReason:
            firstAction === 'REQUEST_CLARIFICATION'
              ? undefined
              : (decisionReason as SupportTicketDecisionReason),
        });
      } else if (isFinalResponse) {
        await finalMutation.mutateAsync({
          action: finalAction,
          content: trimmed,
          decisionReason: decisionReason as SupportTicketDecisionReason,
        });
      }
      setContent('');
      setDecisionReason('');
    } catch (error: any) {
      const apiMessage = error?.response?.data?.message;
      setFormError(
        Array.isArray(apiMessage)
          ? apiMessage.join(' ')
          : apiMessage || 'Não foi possível registrar a resposta.'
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
          Não foi possível carregar os detalhes do ticket.
        </Alert>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate('/admin/tickets')}
          sx={{ minHeight: 44 }}
        >
          Voltar para Tickets
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Button
        startIcon={<ArrowBack />}
        onClick={() => navigate('/admin/tickets')}
        sx={{ mb: 1.5, minHeight: 44, px: 1 }}
      >
        Voltar para Tickets
      </Button>

      <Box sx={{ mb: 2.5 }}>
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
          <TicketStatusChip status={ticket.status} audience="admin" />
        </Stack>
        <Typography variant="h4" component="h1" fontWeight={700}>
          {ticket.subject}
        </Typography>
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

            {(isFirstResponse || isFinalResponse) && (
              <Paper
                component="form"
                onSubmit={handleSubmit}
                variant="outlined"
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  borderRadius: 3,
                  borderColor: 'warning.main',
                }}
              >
                <Typography variant="subtitle1" fontWeight={700} gutterBottom>
                  {isFirstResponse
                    ? '2. Primeira resposta administrativa'
                    : '4. Tréplica final (encerramento obrigatório)'}
                </Typography>

                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mb: 2 }}
                >
                  {isFirstResponse
                    ? 'Peça esclarecimento para abrir a réplica única do usuário, ou decida agora (Acatar/Recusar) encerrando o ticket imediatamente.'
                    : 'Resposta final do protocolo. Ao enviar, o ticket será encerrado definitivamente sem novas interações.'}
                </Typography>

                {formError && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    {formError}
                  </Alert>
                )}

                <Box sx={{ mb: 2 }}>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    fontWeight={600}
                    display="block"
                    sx={{ mb: 1 }}
                  >
                    Ação
                  </Typography>
                  {isFirstResponse ? (
                    <ToggleButtonGroup
                      exclusive
                      fullWidth
                      value={firstAction}
                      onChange={handleFirstActionChange}
                      sx={{
                        flexWrap: { xs: 'wrap', sm: 'nowrap' },
                        '& .MuiToggleButton-root': {
                          minHeight: 44,
                          textTransform: 'none',
                          fontWeight: 600,
                        },
                      }}
                    >
                      <ToggleButton value="REQUEST_CLARIFICATION">
                        Pedir esclarecimento
                      </ToggleButton>
                      <ToggleButton value="ACCEPT" color="success">
                        Acatar
                      </ToggleButton>
                      <ToggleButton value="REJECT" color="error">
                        Recusar
                      </ToggleButton>
                    </ToggleButtonGroup>
                  ) : (
                    <ToggleButtonGroup
                      exclusive
                      fullWidth
                      value={finalAction}
                      onChange={handleFinalActionChange}
                      sx={{
                        '& .MuiToggleButton-root': {
                          minHeight: 44,
                          textTransform: 'none',
                          fontWeight: 600,
                        },
                      }}
                    >
                      <ToggleButton value="ACCEPT" color="success">
                        Acatar e encerrar
                      </ToggleButton>
                      <ToggleButton value="REJECT" color="error">
                        Recusar e encerrar
                      </ToggleButton>
                    </ToggleButtonGroup>
                  )}
                </Box>

                {activeDecision && (
                  <FormControl fullWidth required sx={{ mb: 2 }}>
                    <InputLabel id="ticket-decision-reason-label">
                      Motivo da decisão
                    </InputLabel>
                    <Select
                      labelId="ticket-decision-reason-label"
                      label="Motivo da decisão"
                      value={decisionReason}
                      onChange={e =>
                        setDecisionReason(
                          e.target.value as SupportTicketDecisionReason
                        )
                      }
                      sx={{
                        '& .MuiSelect-select': {
                          fontSize: { xs: '16px', md: '0.95rem' },
                        },
                      }}
                    >
                      {availableReasons.map(reason => (
                        <MenuItem key={reason} value={reason}>
                          {TICKET_REASON_LABELS[reason]}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                )}

                <TextField
                  label={
                    activeDecision
                      ? 'Justificativa da decisão'
                      : 'Solicitação de esclarecimento'
                  }
                  placeholder={
                    activeDecision
                      ? 'Explique de forma clara o motivo da decisão ao usuário'
                      : 'Descreva quais informações faltam para analisar este ticket'
                  }
                  value={content}
                  onChange={e => setContent(e.target.value)}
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
                    color={
                      activeDecision === 'REJECTED'
                        ? 'error'
                        : activeDecision === 'ACCEPTED'
                          ? 'success'
                          : 'primary'
                    }
                    disabled={isPending}
                    sx={{ minHeight: 44, width: { xs: '100%', sm: 'auto' } }}
                  >
                    {isPending
                      ? 'Enviando...'
                      : activeDecision
                        ? activeDecision === 'ACCEPTED'
                          ? 'Acatar e encerrar ticket'
                          : 'Recusar e encerrar ticket'
                        : 'Enviar pedido de esclarecimento'}
                  </Button>
                </Box>
              </Paper>
            )}

            {ticket.status === 'WAITING_USER_REPLY' && (
              <Alert severity="info" sx={{ borderRadius: 2 }}>
                Aguardando a réplica única do usuário. Assim que enviada, este
                ticket voltará para a fila de pendentes.
              </Alert>
            )}
          </Stack>
        </Grid>

        <Grid item xs={12} md={4}>
          <TicketContextCard ticket={ticket} showAuthor />
        </Grid>
      </Grid>
    </Box>
  );
}
