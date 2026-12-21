import React, { useState } from 'react';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useUIStore } from '../../lib/stores/uiStore';

interface CreatedCounterparty {
  id: string;
  name: string;
}

interface QuickCreateCounterpartyProps {
  open: boolean;
  mode: 'payable' | 'receivable';
  onClose: () => void;
  onCreated: (counterparty: CreatedCounterparty) => void;
}

const MODE_COPY = {
  payable: {
    endpoint: '/vendors',
    queryKey: ['vendors'],
    title: 'Novo Fornecedor',
    subtitle: 'Cadastro rápido para Contas a Pagar',
    nameLabel: 'Nome do fornecedor',
    submitLabel: 'Criar Fornecedor',
    successMessage: 'Fornecedor criado com sucesso!',
    errorMessage: 'Erro ao criar fornecedor',
  },
  receivable: {
    endpoint: '/customers',
    queryKey: ['customers'],
    title: 'Novo Cliente',
    subtitle: 'Cadastro rápido para Contas a Receber',
    nameLabel: 'Nome do cliente',
    submitLabel: 'Criar Cliente',
    successMessage: 'Cliente criado com sucesso!',
    errorMessage: 'Erro ao criar cliente',
  },
};

/**
 * Diálogo compacto para cadastro rápido de Fornecedor ou Cliente sem sair do
 * formulário de lançamento da conta.
 */
export const QuickCreateCounterparty: React.FC<
  QuickCreateCounterpartyProps
> = ({ open, mode, onClose, onCreated }) => {
  const copy = MODE_COPY[mode];
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const resetAndClose = () => {
    setName('');
    setEmail('');
    setPhone('');
    setNameError(null);
    onClose();
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, string> = { name: name.trim() };
      if (email.trim()) payload.email = email.trim();
      if (phone.trim()) payload.phone = phone.trim();
      const response = await api.post<CreatedCounterparty>(
        copy.endpoint,
        payload
      );
      return response.data;
    },
    onSuccess: created => {
      void queryClient.invalidateQueries({ queryKey: copy.queryKey });
      showNotification(copy.successMessage, 'success');
      onCreated(created);
      resetAndClose();
    },
    onError: (error: unknown) => {
      const apiMessage = (
        error as { response?: { data?: { message?: string } } }
      )?.response?.data?.message;
      showNotification(apiMessage || copy.errorMessage, 'error');
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setNameError(`${copy.nameLabel} é obrigatório`);
      return;
    }
    setNameError(null);
    mutation.mutate();
  };

  return (
    <Dialog
      open={open}
      onClose={mutation.isPending ? undefined : resetAndClose}
      maxWidth="xs"
      fullWidth
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          <Typography variant="h6" component="span" fontWeight={600}>
            {copy.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {copy.subtitle}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <TextField
              label={copy.nameLabel}
              value={name}
              onChange={event => {
                setName(event.target.value);
                if (nameError) setNameError(null);
              }}
              error={Boolean(nameError)}
              helperText={nameError}
              required
              autoFocus
              fullWidth
              disabled={mutation.isPending}
            />
            <TextField
              label="E-mail (opcional)"
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              fullWidth
              disabled={mutation.isPending}
            />
            <TextField
              label="Telefone (opcional)"
              value={phone}
              onChange={event => setPhone(event.target.value)}
              fullWidth
              disabled={mutation.isPending}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={resetAndClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={mutation.isPending}
            startIcon={
              mutation.isPending ? (
                <CircularProgress size={16} color="inherit" />
              ) : null
            }
          >
            {copy.submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
