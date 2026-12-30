import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import {
  TICKET_STAGE_LABELS,
  formatTicketDateTime,
  type TicketEntry,
} from '../types';

export function TicketTimeline({
  entries,
}: Readonly<{ entries: TicketEntry[] }>) {
  return (
    <Stack spacing={2}>
      {entries.map((entry, index) => {
        const isAdmin = entry.authorRole === 'ADMIN';
        const authorName =
          entry.author?.name ??
          (isAdmin ? 'Administrador do sistema' : 'Usuário removido');

        return (
          <Paper
            key={entry.id}
            variant="outlined"
            sx={{
              p: { xs: 2, sm: 2.5 },
              borderRadius: 3,
              bgcolor: isAdmin ? 'action.hover' : 'background.paper',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                mb: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip
                  size="small"
                  label={`${index + 1}. ${TICKET_STAGE_LABELS[entry.stage]}`}
                  color={isAdmin ? 'primary' : 'default'}
                  variant={isAdmin ? 'filled' : 'outlined'}
                  sx={{ fontWeight: 600 }}
                />
                <Typography variant="body2" fontWeight={600}>
                  {authorName}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                {formatTicketDateTime(entry.createdAt)}
              </Typography>
            </Box>
            <Typography
              variant="body1"
              sx={{
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                maxWidth: '75ch',
                lineHeight: 1.6,
              }}
            >
              {entry.content}
            </Typography>
          </Paper>
        );
      })}
    </Stack>
  );
}
