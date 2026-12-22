import React from 'react';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import type { FieldErrors, UseFormRegister } from 'react-hook-form';

export interface CounterpartyFormFields {
  name: string;
  document?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

interface CounterpartyFormDialogProps {
  open: boolean;
  title: string;
  isEditing: boolean;
  isSubmitting: boolean;
  register: UseFormRegister<CounterpartyFormFields>;
  errors: FieldErrors<CounterpartyFormFields>;
  onClose: () => void;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
}

/**
 * Diálogo de criação/edição compartilhado entre Clientes e Fornecedores.
 */
export const CounterpartyFormDialog: React.FC<CounterpartyFormDialogProps> = ({
  open,
  title,
  isEditing,
  isSubmitting,
  register,
  errors,
  onClose,
  onSubmit,
}) => {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={onSubmit}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Nome"
              fullWidth
              {...register('name')}
              error={!!errors.name}
              helperText={errors.name?.message}
            />
            <TextField
              label="Documento (CPF/CNPJ)"
              fullWidth
              {...register('document')}
            />
            <TextField
              label="Email"
              fullWidth
              type="email"
              {...register('email')}
              error={!!errors.email}
              helperText={errors.email?.message}
            />
            <TextField label="Telefone" fullWidth {...register('phone')} />
            <TextField label="Endereço" fullWidth {...register('address')} />
            <TextField
              label="Observações"
              fullWidth
              multiline
              rows={3}
              {...register('notes')}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting}
            startIcon={isSubmitting ? <CircularProgress size={16} /> : null}
          >
            {isEditing ? 'Salvar' : 'Criar'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
