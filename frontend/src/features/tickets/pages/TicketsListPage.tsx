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
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ConfirmationNumberOutlined from '@mui/icons-material/ConfirmationNumberOutlined';
import { CreateTicketDialog } from '../components/CreateTicketDialog';
import {
  TicketDecisionChip,
  TicketStatusChip,
  TicketTypeChip,
} from '../components/TicketBadges';
import { useMyTickets, useMyTicketsSummary } from '../hooks/useTickets';
import {
  TICKET_TYPE_LABELS,
  formatTicketDateTime,
  type SupportTicketStatus,
  type SupportTicketType,
} from '../types';

type StatusTabValue = 'ALL' | SupportTicketStatus;

const STATUS_TABS: Array<{ value: StatusTabValue; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'WAITING_USER_REPLY', label: 'Aguardando você' },
  { value: 'OPEN', label: 'Em análise' },
  { value: 'WAITING_ADMIN_FINAL', label: 'Réplica enviada' },
  { value: 'CLOSED', label: 'Encerrados' },
];

const TYPE_OPTIONS: Array<{ value: SupportTicketType | 'ALL'; label: string }> =
  [
    { value: 'ALL', label: 'Todos os tipos' },
    { value: 'BUG', label: TICKET_TYPE_LABELS.BUG },
    { value: 'IMPROVEMENT', label: TICKET_TYPE_LABELS.IMPROVEMENT },
    { value: 'FEEDBACK', label: TICKET_TYPE_LABELS.FEEDBACK },
  ];

export function TicketsListPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();

  const [statusTab, setStatusTab] = useState<StatusTabValue>('ALL');
  const [typeFilter, setTypeFilter] = useState<SupportTicketType | 'ALL'>('ALL');
  const [createOpen, setCreateOpen] = useState(false);

  const { data: summary } = useMyTicketsSummary(true);
  const { data, isLoading, isError, refetch } = useMyTickets({
    status: statusTab === 'ALL' ? undefined : statusTab,
    type: typeFilter === 'ALL' ? undefined : typeFilter,
    limit: 50,
  });

  const tickets = data?.items ?? [];

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'center' },
          justifyContent: 'space-between',
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight={700}>
            Meus Tickets
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Canal formal para bugs, melhorias e feedback. Seus tickets são
            pessoais e visíveis em qualquer organização.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => setCreateOpen(true)}
          sx={{ minHeight: 44, alignSelf: { xs: 'stretch', sm: 'auto' } }}
        >
          Novo Ticket
        </Button>
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: 3, mb: 2.5 }}>
        <Tabs
          value={statusTab}
          onChange={(_, next) => setStatusTab(next)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}
        >
          {STATUS_TABS.map(tab => {
            const count =
              tab.value === 'WAITING_USER_REPLY'
                ? summary?.waitingUserReplyCount
                : undefined;
            const label =
              count && count > 0 ? `${tab.label} (${count})` : tab.label;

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
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{ p: 1.5 }}
        >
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
          Não foi possível carregar seus tickets.
        </Alert>
      )}

      {isLoading ? (
        <Stack spacing={1.5}>
          {[1, 2, 3].map(key => (
            <Skeleton
              key={key}
              variant="rounded"
              height={isMobile ? 120 : 56}
              sx={{ borderRadius: 2 }}
            />
          ))}
        </Stack>
      ) : tickets.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 3, sm: 5 },
            borderRadius: 3,
            textAlign: 'center',
          }}
        >
          <ConfirmationNumberOutlined
            sx={{ fontSize: 44, color: 'text.secondary', mb: 1 }}
          />
          <Typography variant="h6" fontWeight={600} gutterBottom>
            Nenhum ticket encontrado
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ maxWidth: 460, mx: 'auto', mb: 2.5 }}
          >
            {statusTab === 'ALL' && typeFilter === 'ALL'
              ? 'Use este canal para relatar bugs, sugerir melhorias ou enviar feedback ao administrador do sistema.'
              : 'Nenhum ticket corresponde aos filtros selecionados.'}
          </Typography>
          {statusTab === 'ALL' && typeFilter === 'ALL' && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => setCreateOpen(true)}
              sx={{ minHeight: 44 }}
            >
              Abrir primeiro ticket
            </Button>
          )}
        </Paper>
      ) : isMobile ? (
        <Stack spacing={1.5}>
          {tickets.map(ticket => (
            <Paper
              key={ticket.id}
              variant="outlined"
              onClick={() => navigate(`/tickets/${ticket.id}`)}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate(`/tickets/${ticket.id}`);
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
                <TicketStatusChip status={ticket.status} audience="user" />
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
                {ticket.organization?.name ?? 'Sem organização'} · Atualizado em{' '}
                {formatTicketDateTime(ticket.updatedAt)}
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
                <TableCell>Tipo</TableCell>
                <TableCell>Organização</TableCell>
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
                  onClick={() => navigate(`/tickets/${ticket.id}`)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {ticket.protocolCode}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 500 }}>{ticket.subject}</TableCell>
                  <TableCell>
                    <TicketTypeChip type={ticket.type} />
                  </TableCell>
                  <TableCell>{ticket.organization?.name ?? '—'}</TableCell>
                  <TableCell>
                    <TicketStatusChip status={ticket.status} audience="user" />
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

      <CreateTicketDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={created => {
          setCreateOpen(false);
          navigate(`/tickets/${created.id}`);
        }}
      />
    </Box>
  );
}
