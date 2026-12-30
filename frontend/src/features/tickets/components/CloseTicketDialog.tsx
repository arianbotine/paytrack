import { useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useCloseTicket } from '../hooks/useTickets';

const QUICK_CLOSURE_REASONS = [
  'Já entendi como funciona',
  'Resolvido por conta própria',
  'Aberto por engano',
  'Não é mais necessário',
] as const;

interface CloseTicketDialogProps {
  open: boolean;
  ticketId: string;
  protocolCode: string;
  onClose: () => void;
}

export function CloseTicketDialog({
  open,
  ticketId,
  protocolCode,
  onClose,
}: Readonly<CloseTicketDialogProps>) {
  const closeMutation = useCloseTicket(ticketId);
  const [content, setContent] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const resetAndClose = () => {
    if (closeMutation.isPending) return;
    setContent('');
    setFormError(null);
    onClose();
  };

  const handleSelectQuickReason = (reason: string) => {
    setContent(reason);
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = content.trim();

    if (!trimmed) {
      setFormError('Informe uma justificativa para encerrar o ticket.');
      return;
    }

    setFormError(null);
    try {
      await closeMutation.mutateAsync({ content: trimmed });
      setContent('');
      onClose();
    } catch (error: any) {
      const apiMessage = error?.response?.data?.message;
      setFormError(
        Array.isArray(apiMessage)
          ? apiMessage.join(' ')
          : apiMessage || 'Não foi possível encerrar este ticket.'
      );
    }
  };

  return (
    <Dialog
      open={open}
      onClose={resetAndClose}
      fullWidth
      maxWidth="sm"
      PaperProps={{
        component: 'form',
        onSubmit: handleSubmit,
        sx: { borderRadius: { xs: 3, sm: 3 } },
      }}
    >
      <DialogTitle sx={{ fontWeight: 700, pb: 1 }}>
        Encerrar ticket {protocolCode}
      </DialogTitle>

      <DialogContent sx={{ pt: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Ao encerrar, este protocolo será finalizado definitivamente e não
          poderá ser reaberto.
        </Typography>

        <Typography
          variant="caption"
          color="text.secondary"
          fontWeight={600}
          display="block"
          sx={{ mb: 1 }}
        >
          Escolha um motivo rápido ou escreva abaixo:
        </Typography>

        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{ mb: 2 }}
        >
          {QUICK_CLOSURE_REASONS.map(reason => {
            const isSelected = content.trim() === reason;

            return (
              <Chip
                key={reason}
                label={reason}
                onClick={() => handleSelectQuickReason(reason)}
                color={isSelected ? 'primary' : 'default'}
                variant={isSelected ? 'filled' : 'outlined'}
                sx={{ minHeight: { xs: 40, md: 32 } }}
              />
            );
          })}
        </Stack>

        {formError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {formError}
          </Alert>
        )}

        <TextField
          label="Justificativa"
          placeholder="Explique brevemente por que deseja encerrar este ticket"
          value={content}
          onChange={e => {
            setContent(e.target.value);
            if (formError) setFormError(null);
          }}
          required
          fullWidth
          multiline
          minRows={3}
          inputProps={{ maxLength: 5000 }}
          sx={{
            '& .MuiInputBase-input': {
              fontSize: { xs: '16px', md: '0.95rem' },
            },
          }}
        />
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          pb: 2.5,
          pt: 1,
          gap: 1,
          flexDirection: { xs: 'column-reverse', sm: 'row' },
        }}
      >
        <Button
          onClick={resetAndClose}
          disabled={closeMutation.isPending}
          sx={{ minHeight: 44, width: { xs: '100%', sm: 'auto' } }}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={closeMutation.isPending}
          sx={{ minHeight: 44, width: { xs: '100%', sm: 'auto' } }}
        >
          {closeMutation.isPending ? 'Encerrando...' : 'Encerrar ticket'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
