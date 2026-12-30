import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ConfirmationNumberOutlined from '@mui/icons-material/ConfirmationNumberOutlined';
import Search from '@mui/icons-material/Search';
import {
  TicketDecisionChip,
  TicketStatusChip,
  TicketTypeChip,
} from '../components/TicketBadges';
import { useAdminTickets, useAdminTicketsSummary } from '../hooks/useTickets';
import {
  TICKET_TYPE_LABELS,
  formatTicketDateTime,
  type AdminTicketQueue,
  type SupportTicketDecision,
  type SupportTicketType,
} from '../types';

const QUEUE_TABS: Array<{ value: AdminTicketQueue; label: string }> = [
  { value: 'PENDING_ADMIN', label: 'Pendentes' },
  { value: 'WAITING_USER', label: 'Aguardando usuário' },
  { value: 'CLOSED', label: 'Encerrados' },
  { value: 'ALL', label: 'Todos' },
];

const TYPE_OPTIONS: Array<{ value: SupportTicketType | 'ALL'; label: string }> =
  [
    { value: 'ALL', label: 'Todos os tipos' },
    { value: 'BUG', label: TICKET_TYPE_LABELS.BUG },
    { value: 'IMPROVEMENT', label: TICKET_TYPE_LABELS.IMPROVEMENT },
    { value: 'FEEDBACK', label: TICKET_TYPE_LABELS.FEEDBACK },
  ];

export function AdminTicketsListPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();

  const [queue, setQueue] = useState<AdminTicketQueue>('PENDING_ADMIN');
  const [typeFilter, setTypeFilter] = useState<SupportTicketType | 'ALL'>('ALL');
  const [decisionFilter, setDecisionFilter] = useState<
    SupportTicketDecision | 'ALL'
  >('ALL');
  const [search, setSearch] = useState('');

  const { data: summary } = useAdminTicketsSummary(true);
  const { data, isLoading, isError, refetch } = useAdminTickets({
    queue,
    type: typeFilter === 'ALL' ? undefined : typeFilter,
    decision:
      queue === 'CLOSED' || queue === 'ALL'
        ? decisionFilter === 'ALL'
          ? undefined
          : decisionFilter
        : undefined,
    search: search.trim() || undefined,
    limit: 50,
  });

  const tickets = data?.items ?? [];

  const getTabCount = (tab: AdminTicketQueue) => {
    if (!summary) return undefined;
    if (tab === 'PENDING_ADMIN') return summary.pendingAdminCount;
    if (tab === 'WAITING_USER') return summary.waitingUserCount;
    if (tab === 'CLOSED') return summary.closedCount;
    return undefined;
  };

  return (
    <Box sx={{ maxWidth: 1280, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" fontWeight={700}>
          Triagem de Tickets
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Acompanhe e decida tickets de bugs, melhorias e feedback enviados
          pelos usuários do PayTrack.
        </Typography>
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: 3, mb: 2.5 }}>
        <Tabs
          value={queue}
          onChange={(_, next) => setQueue(next)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}
        >
          {QUEUE_TABS.map(tab => {
            const count = getTabCount(tab.value);
            const label =
              typeof count === 'number' ? `${tab.label} (${count})` : tab.label;

            return (
              <Tab
                key={tab.value}
                value={tab.value}
                label={label}
                sx={{ minHeight: 48, textTransform: 'none', fontWeight: 600 }}
              />
            );
          })}
        </Tabs>

        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.5}
          alignItems={{ xs: 'stretch', md: 'center' }}
          justifyContent="space-between"
          sx={{ p: 1.5 }}
        >
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {TYPE_OPTIONS.map(option => (
              <Chip
                key={option.value}
                label={option.label}
                color={typeFilter === option.value ? 'primary' : 'default'}
                variant={typeFilter === option.value ? 'filled' : 'outlined'}
                onClick={() => setTypeFilter(option.value)}
                sx={{ minHeight: { xs: 40, md: 32 } }}
              />
            ))}
            {(queue === 'CLOSED' || queue === 'ALL') && (
              <>
                <Chip
                  label="Acatados"
                  color={decisionFilter === 'ACCEPTED' ? 'success' : 'default'}
                  variant={
                    decisionFilter === 'ACCEPTED' ? 'filled' : 'outlined'
                  }
                  onClick={() =>
                    setDecisionFilter(prev =>
                      prev === 'ACCEPTED' ? 'ALL' : 'ACCEPTED'
                    )
                  }
                  sx={{ minHeight: { xs: 40, md: 32 } }}
                />
                <Chip
                  label="Recusados"
                  color={decisionFilter === 'REJECTED' ? 'error' : 'default'}
                  variant={
                    decisionFilter === 'REJECTED' ? 'filled' : 'outlined'
                  }
                  onClick={() =>
                    setDecisionFilter(prev =>
                      prev === 'REJECTED' ? 'ALL' : 'REJECTED'
                    )
                  }
                  sx={{ minHeight: { xs: 40, md: 32 } }}
                />
                <Chip
                  label="Cancelados"
                  color={decisionFilter === 'CANCELLED' ? 'primary' : 'default'}
                  variant={
                    decisionFilter === 'CANCELLED' ? 'filled' : 'outlined'
                  }
                  onClick={() =>
                    setDecisionFilter(prev =>
                      prev === 'CANCELLED' ? 'ALL' : 'CANCELLED'
                    )
                  }
                  sx={{ minHeight: { xs: 40, md: 32 } }}
                />
              </>
            )}
          </Stack>

          <TextField
            size="small"
            placeholder="Buscar protocolo, assunto ou autor"
            value={search}
            onChange={e => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <Search
                  fontSize="small"
                  sx={{ mr: 1, color: 'text.secondary' }}
                />
              ),
            }}
            sx={{
              minWidth: { md: 280 },
              '& .MuiInputBase-input': {
                fontSize: { xs: '16px', md: '0.875rem' },
              },
            }}
          />
        </Stack>
      </Paper>

      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          }
          sx={{ mb: 2 }}
        >
          Não foi possível carregar os tickets administrativos.
        </Alert>
      )}

      {isLoading ? (
        <Stack spacing={1.5}>
          {[1, 2, 3].map(key => (
            <Skeleton
              key={key}
              variant="rounded"
              height={isMobile ? 128 : 56}
              sx={{ borderRadius: 2 }}
            />
          ))}
        </Stack>
      ) : tickets.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{ p: { xs: 3, sm: 5 }, borderRadius: 3, textAlign: 'center' }}
        >
          <ConfirmationNumberOutlined
            sx={{ fontSize: 44, color: 'text.secondary', mb: 1 }}
          />
          <Typography variant="h6" fontWeight={600} gutterBottom>
            Nenhum ticket nesta fila
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {queue === 'PENDING_ADMIN'
              ? 'Tudo em dia! Não há tickets aguardando sua resposta ou tréplica.'
              : 'Nenhum registro corresponde aos filtros aplicados.'}
          </Typography>
        </Paper>
      ) : isMobile ? (
        <Stack spacing={1.5}>
          {tickets.map(ticket => (
            <Paper
              key={ticket.id}
              variant="outlined"
              onClick={() => navigate(`/admin/tickets/${ticket.id}`)}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate(`/admin/tickets/${ticket.id}`);
                }
              }}
              sx={{
                p: 2,
                borderRadius: 3,
                cursor: 'pointer',
                '&:active': { bgcolor: 'action.hover' },
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                  mb: 1,
                }}
              >
                <Typography variant="caption" fontWeight={700} color="primary">
                  {ticket.protocolCode}
                </Typography>
                <TicketStatusChip status={ticket.status} audience="admin" />
              </Box>
              <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
                {ticket.subject}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                <TicketTypeChip type={ticket.type} />
                {ticket.decision && (
                  <TicketDecisionChip decision={ticket.decision} />
                )}
              </Stack>
              <Typography variant="caption" color="text.secondary" display="block">
                {ticket.createdByUser?.name ?? 'Usuário removido'} ·{' '}
                {ticket.organization?.name ?? 'Sem organização'}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block">
                Atualizado em {formatTicketDateTime(ticket.updatedAt)}
              </Typography>
            </Paper>
          ))}
        </Stack>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Protocolo</TableCell>
                <TableCell>Assunto</TableCell>
                <TableCell>Autor</TableCell>
                <TableCell>Organização</TableCell>
                <TableCell>Tipo</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Decisão</TableCell>
                <TableCell>Atualizado em</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tickets.map(ticket => (
                <TableRow
                  key={ticket.id}
                  hover
                  onClick={() => navigate(`/admin/tickets/${ticket.id}`)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {ticket.protocolCode}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 500 }}>{ticket.subject}</TableCell>
                  <TableCell>
                    {ticket.createdByUser?.name ?? 'Usuário removido'}
                  </TableCell>
                  <TableCell>{ticket.organization?.name ?? '—'}</TableCell>
                  <TableCell>
                    <TicketTypeChip type={ticket.type} />
                  </TableCell>
                  <TableCell>
                    <TicketStatusChip status={ticket.status} audience="admin" />
                  </TableCell>
                  <TableCell>
                    {ticket.decision ? (
                      <TicketDecisionChip decision={ticket.decision} />
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        —
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {formatTicketDateTime(ticket.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
