import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Container,
  Typography,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  Chip,
  CircularProgress,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Edit from '@mui/icons-material/Edit';
import Visibility from '@mui/icons-material/Visibility';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/authStore';
import { GenerateInviteCodeDialog } from '@/features/invite-codes/components/GenerateInviteCodeDialog';

const getDialogTitle = (viewingOrg: boolean, editingOrg: boolean) => {
  if (viewingOrg) return 'Visualizar Organização';
  if (editingOrg) return 'Editar Organização';
  return 'Nova Organização';
};

const organizationSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  document: z.string().optional(),
  email: z.string().email('Email inválido').optional().or(z.literal('')),
  phone: z.string().optional(),
  address: z.string().optional(),
  maxUsers: z
    .string()
    .optional()
    .refine(
      val => {
        if (!val || val.trim() === '') return true;
        const parsed = Number(val);
        return Number.isInteger(parsed) && parsed >= 1;
      },
      { message: 'Informe um número inteiro maior ou igual a 1' }
    ),
});

type OrganizationFormData = z.infer<typeof organizationSchema>;

interface Organization {
  id: string;
  name: string;
  document?: string;
  email?: string;
  phone?: string;
  address?: string;
  isActive: boolean;
  maxUsers?: number | null;
  activeUsersCount?: number;
  activeCodesCount?: number;
  _count?: {
    users: number;
    payables: number;
    receivables: number;
  };
}

const EMPTY_ORGANIZATION_FORM: OrganizationFormData = {
  name: '',
  document: '',
  email: '',
  phone: '',
  address: '',
  maxUsers: '',
};

function toOrganizationFormData(org: Organization): OrganizationFormData {
  return {
    name: org.name,
    document: org.document || '',
    email: org.email || '',
    phone: org.phone || '',
    address: org.address || '',
    maxUsers:
      org.maxUsers !== null && org.maxUsers !== undefined
        ? String(org.maxUsers)
        : '',
  };
}

function getOrgUsage(org: Organization): number {
  return (org.activeUsersCount ?? 0) + (org.activeCodesCount ?? 0);
}

function buildPayload(data: OrganizationFormData) {
  const trimmedMax = data.maxUsers?.trim();
  return {
    name: data.name,
    document: data.document,
    email: data.email,
    phone: data.phone,
    address: data.address,
    maxUsers: trimmedMax ? Number(trimmedMax) : null,
  };
}

export function AdminOrganizationsPage() {
  const queryClient = useQueryClient();
  const { setAuth } = useAuthStore();
  const [openDialog, setOpenDialog] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [viewingOrg, setViewingOrg] = useState<Organization | null>(null);
  const [inviteOrg, setInviteOrg] = useState<Organization | null>(null);
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<OrganizationFormData>({
    resolver: zodResolver(organizationSchema),
    defaultValues: EMPTY_ORGANIZATION_FORM,
  });

  const watchedMaxUsers = watch('maxUsers');

  const { data: organizations, isLoading } = useQuery({
    queryKey: ['admin-organizations'],
    queryFn: async () => {
      const response = await api.get('/admin/organizations');
      return response.data as Organization[];
    },
    retry: 1,
    retryDelay: 1000,
  });

  const createMutation = useMutation({
    mutationFn: async (data: OrganizationFormData) => {
      return api.post('/admin/organizations', buildPayload(data));
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });

      try {
        const response = await api.get('/auth/me');
        const currentAccessToken = useAuthStore.getState().accessToken;
        if (currentAccessToken) {
          setAuth(response.data, currentAccessToken);
        }
      } catch (err) {
        console.error('Erro ao atualizar informações do usuário:', err);
      }

      handleCloseDialog();
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.data?.message || 'Erro ao criar organização');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: OrganizationFormData;
    }) => {
      return api.patch(`/admin/organizations/${id}`, buildPayload(data));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes-capacity'] });
      handleCloseDialog();
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.data?.message || 'Erro ao atualizar organização');
    },
  });

  const handleOpenCreateDialog = () => {
    setEditingOrg(null);
    setViewingOrg(null);
    reset(EMPTY_ORGANIZATION_FORM);
    setError('');
    setOpenDialog(true);
  };

  const handleOpenEditDialog = (org: Organization) => {
    setEditingOrg(org);
    setViewingOrg(null);
    reset(toOrganizationFormData(org));
    setError('');
    setOpenDialog(true);
  };

  const handleOpenViewDialog = (org: Organization) => {
    setViewingOrg(org);
    setEditingOrg(null);
    reset(toOrganizationFormData(org));
    setError('');
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingOrg(null);
    setViewingOrg(null);
    reset(EMPTY_ORGANIZATION_FORM);
    setError('');
  };

  const onSubmit = (data: OrganizationFormData) => {
    if (viewingOrg) return;
    if (editingOrg) {
      updateMutation.mutate({ id: editingOrg.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const editingUsage = editingOrg ? getOrgUsage(editingOrg) : 0;
  const parsedWatchedMax =
    watchedMaxUsers && watchedMaxUsers.trim() !== ''
      ? Number(watchedMaxUsers)
      : null;
  const showLowerLimitWarning =
    Boolean(editingOrg) &&
    parsedWatchedMax !== null &&
    Number.isInteger(parsedWatchedMax) &&
    parsedWatchedMax >= 1 &&
    parsedWatchedMax < editingUsage;

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 3,
        }}
      >
        <Typography variant="h4" component="h1" fontWeight="bold">
          Organizações
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleOpenCreateDialog}
        >
          Nova Organização
        </Button>
      </Box>

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Nome</TableCell>
                <TableCell>CNPJ</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Usuários</TableCell>
                <TableCell>Capacidade</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Ações</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={7} align="center">
                    Carregando...
                  </TableCell>
                </TableRow>
              )}
              {organizations?.map(org => {
                const usage = getOrgUsage(org);
                const hasLimit =
                  org.maxUsers !== null && org.maxUsers !== undefined;
                const isAtOrOverLimit = hasLimit && usage >= (org.maxUsers ?? 0);

                return (
                  <TableRow key={org.id}>
                    <TableCell>{org.name}</TableCell>
                    <TableCell>{org.document || '-'}</TableCell>
                    <TableCell>{org.email || '-'}</TableCell>
                    <TableCell sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {org._count?.users || 0}
                    </TableCell>
                    <TableCell>
                      {hasLimit ? (
                        <Box>
                          <Chip
                            label={`${usage} / ${org.maxUsers}`}
                            color={isAtOrOverLimit ? 'warning' : 'default'}
                            variant={isAtOrOverLimit ? 'filled' : 'outlined'}
                            size="small"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          />
                          {(org.activeCodesCount ?? 0) > 0 && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', mt: 0.25 }}
                            >
                              {org.activeUsersCount ?? 0} ativos ·{' '}
                              {org.activeCodesCount} cód.
                            </Typography>
                          )}
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          Ilimitado
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={org.isActive ? 'Ativa' : 'Inativa'}
                        color={org.isActive ? 'success' : 'default'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => setInviteOrg(org)}
                        disabled={!org.isActive}
                        title={
                          org.isActive
                            ? 'Gerar código de acesso'
                            : 'Organização inativa'
                        }
                      >
                        <VpnKeyOutlined />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleOpenViewDialog(org)}
                        title="Visualizar"
                      >
                        <Visibility />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleOpenEditDialog(org)}
                        title="Editar"
                      >
                        <Edit />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog
        open={openDialog}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogTitle>
            {getDialogTitle(!!viewingOrg, !!editingOrg)}
          </DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <TextField
              fullWidth
              label="Nome"
              margin="normal"
              required
              disabled={!!viewingOrg}
              error={!!errors.name}
              helperText={errors.name?.message}
              {...register('name')}
            />
            <TextField
              fullWidth
              label="CNPJ"
              margin="normal"
              disabled={!!viewingOrg}
              error={!!errors.document}
              helperText={errors.document?.message}
              {...register('document')}
            />
            <TextField
              fullWidth
              label="Email"
              type="email"
              margin="normal"
              disabled={!!viewingOrg}
              error={!!errors.email}
              helperText={errors.email?.message}
              {...register('email')}
            />
            <TextField
              fullWidth
              label="Telefone"
              margin="normal"
              disabled={!!viewingOrg}
              error={!!errors.phone}
              helperText={errors.phone?.message}
              {...register('phone')}
            />
            <TextField
              fullWidth
              label="Endereço"
              margin="normal"
              multiline
              rows={2}
              disabled={!!viewingOrg}
              error={!!errors.address}
              helperText={errors.address?.message}
              {...register('address')}
            />
            {!viewingOrg && (
              <>
                <TextField
                  fullWidth
                  type="number"
                  label="Limite de usuários"
                  margin="normal"
                  placeholder="Ilimitado"
                  inputProps={{ min: 1, step: 1 }}
                  error={!!errors.maxUsers}
                  helperText={
                    errors.maxUsers?.message ||
                    'Soma de usuários ativos e códigos ativos. Deixe em branco para ilimitado.'
                  }
                  {...register('maxUsers')}
                />
                {showLowerLimitWarning && (
                  <Alert severity="info" sx={{ mt: 1 }}>
                    O uso atual é de {editingUsage} vaga
                    {editingUsage === 1 ? '' : 's'} (
                    {editingOrg?.activeUsersCount ?? 0} usuários ativos e{' '}
                    {editingOrg?.activeCodesCount ?? 0} códigos ativos). Nenhum
                    acesso será removido, mas novas gerações de código ficarão
                    bloqueadas até o uso ficar abaixo de {parsedWatchedMax}.
                  </Alert>
                )}
              </>
            )}
            {viewingOrg && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Estatísticas:
                </Typography>
                <Typography variant="body2">
                  • Usuários vinculados: {viewingOrg._count?.users || 0}
                </Typography>
                <Typography variant="body2">
                  • Capacidade:{' '}
                  {viewingOrg.maxUsers !== null &&
                  viewingOrg.maxUsers !== undefined
                    ? `${getOrgUsage(viewingOrg)} / ${viewingOrg.maxUsers} (${viewingOrg.activeUsersCount ?? 0} ativos, ${viewingOrg.activeCodesCount ?? 0} códigos)`
                    : 'Ilimitado'}
                </Typography>
                <Typography variant="body2">
                  • Contas a Pagar: {viewingOrg._count?.payables || 0}
                </Typography>
                <Typography variant="body2">
                  • Contas a Receber: {viewingOrg._count?.receivables || 0}
                </Typography>
              </Box>
            )}
          </DialogContent>
          <DialogActions>
            <Button
              onClick={handleCloseDialog}
              disabled={
                !viewingOrg &&
                (createMutation.isPending || updateMutation.isPending)
              }
            >
              Fechar
            </Button>
            {!viewingOrg && (
              <Button
                type="submit"
                variant="contained"
                disabled={createMutation.isPending || updateMutation.isPending}
                startIcon={
                  createMutation.isPending || updateMutation.isPending ? (
                    <CircularProgress size={16} />
                  ) : null
                }
              >
                {editingOrg ? 'Salvar' : 'Criar'}
              </Button>
            )}
          </DialogActions>
        </form>
      </Dialog>

      <GenerateInviteCodeDialog
        open={Boolean(inviteOrg)}
        onClose={() => setInviteOrg(null)}
        mode="admin"
        organizations={organizations || []}
        initialOrganizationId={inviteOrg?.id}
      />
    </Container>
  );
}
