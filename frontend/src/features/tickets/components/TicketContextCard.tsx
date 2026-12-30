import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  Paper,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import {
  formatTicketDateTime,
  getTicketMenuLabel,
  type TicketSummary,
} from '../types';
import { TicketTypeChip } from './TicketBadges';

function ContextRows({
  ticket,
  showAuthor,
}: Readonly<{ ticket: TicketSummary; showAuthor: boolean }>) {
  return (
    <Stack spacing={1.5}>
      <Box>
        <Typography variant="caption" color="text.secondary" display="block">
          Protocolo
        </Typography>
        <Typography variant="body2" fontWeight={600}>
          {ticket.protocolCode}
        </Typography>
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
          Tipo
        </Typography>
        <TicketTypeChip type={ticket.type} />
      </Box>
      {showAuthor && (
        <Box>
          <Typography variant="caption" color="text.secondary" display="block">
            Autor
          </Typography>
          <Typography variant="body2" fontWeight={500}>
            {ticket.createdByUser?.name ?? 'Usuário removido'}
          </Typography>
          {ticket.createdByUser?.email && (
            <Typography variant="caption" color="text.secondary">
              {ticket.createdByUser.email}
            </Typography>
          )}
        </Box>
      )}
      <Box>
        <Typography variant="caption" color="text.secondary" display="block">
          Organização de contexto
        </Typography>
        <Typography variant="body2">
          {ticket.organization?.name ?? 'Não informada'}
        </Typography>
      </Box>
      {ticket.relatedMenus.length > 0 && (
        <Box>
          <Typography
            variant="caption"
            color="text.secondary"
            display="block"
            sx={{ mb: 0.75 }}
          >
            Áreas relacionadas
          </Typography>
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
            {ticket.relatedMenus.map(menuKey => (
              <Chip
                key={menuKey}
                label={getTicketMenuLabel(menuKey)}
                size="small"
                variant="outlined"
              />
            ))}
          </Stack>
        </Box>
      )}
      <Box>
        <Typography variant="caption" color="text.secondary" display="block">
          Aberto em
        </Typography>
        <Typography variant="body2">
          {formatTicketDateTime(ticket.createdAt)}
        </Typography>
      </Box>
      <Box>
        <Typography variant="caption" color="text.secondary" display="block">
          Última atualização
        </Typography>
        <Typography variant="body2">
          {formatTicketDateTime(ticket.updatedAt)}
        </Typography>
      </Box>
    </Stack>
  );
}

export function TicketContextCard({
  ticket,
  showAuthor = false,
}: Readonly<{ ticket: TicketSummary; showAuthor?: boolean }>) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  if (isMobile) {
    return (
      <Accordion
        variant="outlined"
        disableGutters
        sx={{ borderRadius: '12px !important', overflow: 'hidden' }}
      >
        <AccordionSummary expandIcon={<ExpandMore />}>
          <Typography variant="subtitle2" fontWeight={600}>
            Detalhes do protocolo
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <ContextRows ticket={ticket} showAuthor={showAuthor} />
        </AccordionDetails>
      </Accordion>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2 }}>
        Detalhes do protocolo
      </Typography>
      <ContextRows ticket={ticket} showAuthor={showAuthor} />
    </Paper>
  );
}
