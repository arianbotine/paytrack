import React, { useState } from 'react';
import {
  Box,
  Button,
  Paper,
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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Tooltip,
  Typography,
  Grid,
  Alert,
  Switch,
  FormControlLabel,
  CircularProgress,
  Tabs,
  Tab,
  LinearProgress,
  Stack,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import PersonIcon from '@mui/icons-material/Person';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '../../../lib/api';
import { PageHeader } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { useUIStore } from '../../../lib/stores/uiStore';
import { useAuthStore } from '../../../lib/stores/authStore';
import { formatLocalDate } from '../../../shared/utils/dateUtils';
import { inviteCodesApi } from '../../invite-codes/inviteCodesApi';
import {
  formatInviteCode,
  type InviteCodeItem,
} from '../../invite-codes/inviteCodeUtils';
import { GenerateInviteCodeDialog } from '../../invite-codes/components/GenerateInviteCodeDialog';
import { InviteCodesTable } from '../../invite-codes/components/InviteCodesTable';

const userSchema = z
  .object({
    name: z.string().min(1, 'Nome é obrigatório').max(100),
    email: z.string().email('E-mail inválido'),
    password: z
      .string()
      .min(1, 'Senha é obrigatória')
      .optional()
      .or(z.literal('')),
    confirmPassword: z.string().optional().or(z.literal('')),
    role: z.enum(['OWNER', 'ADMIN', 'ACCOUNTANT', 'VIEWER']),
    isActive: z.boolean(),
  })
  .refine(
    data => {
      // Only validate password confirmation when creating a new user or when password is provided
      if (data.password && data.password.length > 0) {
        return data.password === data.confirmPassword;
      }
      return true;
    },
    {
      message: 'As senhas não coincidem',
      path: ['confirmPassword'],
    }
  );

type UserFormData = z.infer<typeof userSchema>;

type CreateUserData = Omit<UserFormData, 'isActive'>;

interface User {
  id: string;
  name: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER';
  isSystemAdmin?: boolean;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

const ROLES = [
  { value: 'OWNER', label: 'Proprietário', color: 'error' as const },
  { value: 'ADMIN', label: 'Administrador', color: 'warning' as const },
  { value: 'ACCOUNTANT', label: 'Contador', color: 'info' as const },
  { value: 'VIEWER', label: 'Visualizador', color: 'default' as const },
];

export const UsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const { user: currentUser } = useAuthStore();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'invite-codes'>('users');
  const [generateCodeOpen, setGenerateCodeOpen] = useState(false);
  const [codeToRevoke, setCodeToRevoke] = useState<InviteCodeItem | null>(null);

  const isOwner = currentUser?.currentOrganization?.role === 'OWNER';
  const canManageUsers =
    isOwner || currentUser?.currentOrganization?.role === 'ADMIN';

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      role: 'VIEWER',
      isActive: true,
    },
  });

  const passwordValue = watch('password');

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const response = await api.get('/users');
      return response.data;
    },
  });

  const { data: inviteCodes = [], isLoading: isLoadingInviteCodes } = useQuery({
    queryKey: ['org-invite-codes'],
    queryFn: () => inviteCodesApi.listOrgCodes(),
    enabled: isOwner,
  });

  const { data: orgCapacity } = useQuery({
    queryKey: ['org-invite-codes-capacity'],
    queryFn: () => inviteCodesApi.getOrgCapacity(),
    enabled: isOwner,
  });

  const isInviteLimitReached = Boolean(orgCapacity?.isAtLimit);
  const capacityPercent =
    orgCapacity?.maxUsers && orgCapacity.maxUsers > 0
      ? Math.min(100, Math.round((orgCapacity.usedSlots / orgCapacity.maxUsers) * 100))
      : 0;

  const revokeInviteCodeMutation = useMutation({
    mutationFn: (id: string) => inviteCodesApi.revokeOrgCode(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes'] });
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes-capacity'] });
      showNotification('Código de acesso revogado com sucesso!', 'success');
      setCodeToRevoke(null);
    },
    onError: (error: unknown) => {
      const errorResponse = error as {
        response?: { data?: { message?: string } };
      };
      const message =
        errorResponse.response?.data?.message ||
        'Erro ao revogar código de acesso';
      showNotification(message, 'error');
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateUserData) => api.post('/users', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes-capacity'] });
      showNotification('Usuário criado com sucesso!', 'success');
      handleCloseDialog();
    },
    onError: (error: unknown) => {
      const errorResponse = error as {
        response?: { data?: { message?: string } };
      };
      const message =
        errorResponse.response?.data?.message || 'Erro ao criar usuário';
      showNotification(message, 'error');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Pick<UserFormData, 'role' | 'isActive'>;
    }) => api.patch(`/users/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes-capacity'] });
      showNotification('Usuário atualizado com sucesso!', 'success');
      handleCloseDialog();
    },
    onError: (error: unknown) => {
      const errorResponse = error as {
        response?: { data?: { message?: string } };
      };
      const message =
        errorResponse.response?.data?.message || 'Erro ao atualizar usuário';
      showNotification(message, 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/users/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes-capacity'] });
      showNotification('Usuário excluído com sucesso!', 'success');
      setDeleteDialogOpen(false);
      setSelectedUser(null);
    },
    onError: (error: unknown) => {
      const errorResponse = error as {
        response?: { data?: { message?: string } };
      };
      const message =
        errorResponse.response?.data?.message || 'Erro ao excluir usuário';
      showNotification(message, 'error');
    },
  });

  const handleOpenDialog = (user?: User) => {
    if (user) {
      setSelectedUser(user);
      reset({
        name: user.name,
        email: user.email,
        password: '',
        confirmPassword: '',
        role: user.role,
        isActive: user.isActive,
      });
    } else {
      setSelectedUser(null);
      reset({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: 'VIEWER',
        isActive: true,
      });
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setSelectedUser(null);
    reset();
  };

  const onSubmit = (data: UserFormData) => {
    if (selectedUser) {
      updateMutation.mutate({
        id: selectedUser.id,
        data: {
          role: data.role,
          isActive: data.isActive,
        },
      });
    } else {
      const createData: CreateUserData = {
        name: data.name,
        email: data.email,
        password: data.password,
        role: data.role,
      };
      createMutation.mutate(createData);
    }
  };

  const handleDelete = (user: User) => {
    setSelectedUser(user);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = () => {
    if (selectedUser) {
      deleteMutation.mutate(selectedUser.id);
    }
  };

  const getRoleChip = (role: string) => {
    const roleConfig = ROLES.find(r => r.value === role);
    return (
      <Chip
        label={roleConfig?.label || role}
        color={roleConfig?.color}
        size="small"
      />
    );
  };

  const canEditUser = (user: User) => {
    if (user.id === currentUser?.id) return false;
    if (user.isSystemAdmin) return false;
    if (currentUser?.currentOrganization?.role === 'OWNER') return true;
    if (
      currentUser?.currentOrganization?.role === 'ADMIN' &&
      user.role !== 'OWNER'
    )
      return true;
    return false;
  };

  const canDeleteUser = (user: User) => {
    if (user.id === currentUser?.id) return false;
    if (user.isSystemAdmin) return false;
    if (currentUser?.currentOrganization?.role === 'OWNER') return true;
    if (
      currentUser?.currentOrganization?.role === 'ADMIN' &&
      user.role !== 'OWNER' &&
      user.role !== 'ADMIN'
    )
      return true;
    return false;
  };

  const renderTableBody = () => {
    if (isLoading) {
      return (
        <TableRow>
          <TableCell colSpan={7} align="center">
            Carregando...
          </TableCell>
        </TableRow>
      );
    }

    if (users.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={7} align="center">
            Nenhum usuário encontrado
          </TableCell>
        </TableRow>
      );
    }

    return users.map((user: User) => (
      <TableRow key={user.id} hover>
        <TableCell>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <PersonIcon color="action" />
            <Box>
              <Typography fontWeight="medium">{user.name}</Typography>
              {user.id === currentUser?.id && (
                <Typography variant="caption" color="primary">
                  (você)
                </Typography>
              )}
            </Box>
          </Box>
        </TableCell>
        <TableCell>{user.email}</TableCell>
        <TableCell>{getRoleChip(user.role)}</TableCell>
        <TableCell>
          <Chip
            label={user.isActive ? 'Ativo' : 'Inativo'}
            color={user.isActive ? 'success' : 'default'}
            size="small"
            variant="outlined"
          />
        </TableCell>
        <TableCell>
          {user.lastLoginAt && user.lastLoginAt !== null
            ? new Date(user.lastLoginAt).toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Nunca acessou'}
        </TableCell>
        <TableCell>{formatLocalDate(user.createdAt)}</TableCell>
        <TableCell align="right">
          <Tooltip
            title={canEditUser(user) ? 'Editar' : 'Sem permissão para editar'}
          >
            <span>
              <IconButton
                size="small"
                onClick={() => handleOpenDialog(user)}
                disabled={!canEditUser(user)}
              >
                <EditIcon />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip
            title={
              canDeleteUser(user) ? 'Excluir' : 'Sem permissão para excluir'
            }
          >
            <span>
              <IconButton
                size="small"
                color="error"
                onClick={() => handleDelete(user)}
                disabled={!canDeleteUser(user)}
              >
                <DeleteIcon />
              </IconButton>
            </span>
          </Tooltip>
        </TableCell>
      </TableRow>
    ));
  };

  if (!canManageUsers) {
    return (
      <Box>
        <PageHeader
          title="Usuários"
          subtitle="Você não tem permissão para gerenciar usuários"
        />
        <Alert severity="warning">
          Apenas proprietários e administradores podem gerenciar usuários.
        </Alert>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Usuários"
        subtitle="Gerencie os usuários da organização"
        action={{ label: 'Novo Usuário', onClick: () => handleOpenDialog() }}
        secondaryAction={
          isOwner
            ? {
                label: 'Gerar código',
                icon: <VpnKeyOutlined />,
                onClick: () => setGenerateCodeOpen(true),
                disabled: isInviteLimitReached,
              }
            : undefined
        }
      />

      {isOwner && (
        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}>
          <Tabs
            value={activeTab}
            onChange={(_e, next) => setActiveTab(next)}
            aria-label="Abas de gestão de usuários"
          >
            <Tab label="Usuários" value="users" />
            <Tab label="Códigos de acesso" value="invite-codes" />
          </Tabs>
        </Box>
      )}

      {!isOwner || activeTab === 'users' ? (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Nome</TableCell>
                <TableCell>E-mail</TableCell>
                <TableCell>Perfil</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Último Acesso</TableCell>
                <TableCell>Criado em</TableCell>
                <TableCell align="right">Ações</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>{renderTableBody()}</TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Stack spacing={2}>
          {orgCapacity && (
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 2,
              }}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1}
                sx={{ mb: orgCapacity.maxUsers !== null ? 1.25 : 0 }}
              >
                <Box>
                  <Typography
                    variant="subtitle2"
                    fontWeight="bold"
                    sx={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {orgCapacity.maxUsers !== null
                      ? `${orgCapacity.usedSlots} de ${orgCapacity.maxUsers} vagas em uso`
                      : 'Capacidade ilimitada'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {orgCapacity.activeUsersCount} usuário
                    {orgCapacity.activeUsersCount === 1 ? '' : 's'} ativo
                    {orgCapacity.activeUsersCount === 1 ? '' : 's'} ·{' '}
                    {orgCapacity.activeCodesCount} código
                    {orgCapacity.activeCodesCount === 1 ? '' : 's'} ativo
                    {orgCapacity.activeCodesCount === 1 ? '' : 's'}
                  </Typography>
                </Box>
                {orgCapacity.maxUsers !== null && (
                  <Chip
                    size="small"
                    color={isInviteLimitReached ? 'warning' : 'success'}
                    variant={isInviteLimitReached ? 'filled' : 'outlined'}
                    label={
                      isInviteLimitReached
                        ? 'Limite atingido'
                        : `${orgCapacity.remainingSlots} vaga${orgCapacity.remainingSlots === 1 ? '' : 's'} livre${orgCapacity.remainingSlots === 1 ? '' : 's'}`
                    }
                  />
                )}
              </Stack>
              {orgCapacity.maxUsers !== null && (
                <LinearProgress
                  variant="determinate"
                  value={capacityPercent}
                  color={isInviteLimitReached ? 'warning' : 'primary'}
                  sx={{ height: 6, borderRadius: 3 }}
                />
              )}
              {isInviteLimitReached && (
                <Alert severity="warning" sx={{ mt: 1.5 }}>
                  Esta organização atingiu o limite de vagas. Revogue um código
                  ativo abaixo para liberar uma vaga imediatamente ou solicite
                  ampliação ao administrador do sistema.
                </Alert>
              )}
            </Paper>
          )}
          <InviteCodesTable
            codes={inviteCodes}
            isLoading={isLoadingInviteCodes}
            onRequestRevoke={item => setCodeToRevoke(item)}
          />
        </Stack>
      )}

      {/* Create/Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSubmit(onSubmit)}>
          <DialogTitle>
            {selectedUser ? 'Editar Usuário' : 'Novo Usuário'}
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              {selectedUser ? (
                <Grid item xs={12}>
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: 1,
                      bgcolor: 'action.hover',
                    }}
                  >
                    <Typography variant="subtitle2">
                      {selectedUser.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {selectedUser.email}
                    </Typography>
                  </Box>
                </Grid>
              ) : (
                <>
                  <Grid item xs={12}>
                    <Controller
                      name="name"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          label="Nome"
                          fullWidth
                          error={!!errors.name}
                          helperText={errors.name?.message}
                        />
                      )}
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <Controller
                      name="email"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          label="E-mail"
                          type="email"
                          fullWidth
                          error={!!errors.email}
                          helperText={errors.email?.message}
                        />
                      )}
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <Controller
                      name="password"
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          label="Senha"
                          type="password"
                          fullWidth
                          error={!!errors.password}
                          helperText={errors.password?.message}
                        />
                      )}
                    />
                  </Grid>

                  {passwordValue && passwordValue.length > 0 && (
                    <Grid item xs={12}>
                      <Controller
                        name="confirmPassword"
                        control={control}
                        render={({ field }) => (
                          <TextField
                            {...field}
                            label="Confirmar Senha"
                            type="password"
                            fullWidth
                            error={!!errors.confirmPassword}
                            helperText={errors.confirmPassword?.message}
                          />
                        )}
                      />
                    </Grid>
                  )}
                </>
              )}

              <Grid item xs={12}>
                <Controller
                  name="role"
                  control={control}
                  render={({ field }) => (
                    <FormControl fullWidth error={!!errors.role}>
                      <InputLabel>Perfil</InputLabel>
                      <Select {...field} label="Perfil">
                        {ROLES.filter(role => {
                          if (
                            role.value === 'OWNER' &&
                            currentUser?.currentOrganization?.role !== 'OWNER'
                          ) {
                            return false;
                          }
                          return true;
                        }).map(role => (
                          <MenuItem key={role.value} value={role.value}>
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                              }}
                            >
                              <Chip
                                label={role.label}
                                color={role.color}
                                size="small"
                              />
                            </Box>
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  )}
                />
              </Grid>

              {selectedUser && (
                <Grid item xs={12}>
                  <Controller
                    name="isActive"
                    control={control}
                    render={({ field }) => (
                      <FormControlLabel
                        control={<Switch {...field} checked={field.value} />}
                        label="Usuário ativo na organização"
                      />
                    )}
                  />
                </Grid>
              )}
            </Grid>

            <Alert severity="info" sx={{ mt: 2 }}>
              <Typography variant="body2">
                <strong>Perfis disponíveis:</strong>
              </Typography>
              <Typography variant="body2">
                • <strong>Proprietário:</strong> Acesso total ao sistema
              </Typography>
              <Typography variant="body2">
                • <strong>Administrador:</strong> Gerencia usuários e dados
              </Typography>
              <Typography variant="body2">
                • <strong>Contador:</strong> Gerencia contas, pagamentos e
                categorias
              </Typography>
              <Typography variant="body2">
                • <strong>Visualizador:</strong> Apenas visualização
              </Typography>
            </Alert>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={handleCloseDialog}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              Cancelar
            </Button>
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
              {selectedUser ? 'Salvar' : 'Criar'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        title="Excluir Usuário"
        message={`Tem certeza que deseja excluir o usuário "${selectedUser?.name}"? Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleteDialogOpen(false);
          setSelectedUser(null);
        }}
        isLoading={deleteMutation.isPending}
      />

      {isOwner && (
        <>
          <GenerateInviteCodeDialog
            open={generateCodeOpen}
            onClose={() => setGenerateCodeOpen(false)}
            mode="organization"
            organizationName={currentUser?.currentOrganization?.name}
          />

          <ConfirmDialog
            open={Boolean(codeToRevoke)}
            title="Revogar Código de Acesso"
            message={`Tem certeza que deseja revogar o código "${codeToRevoke ? formatInviteCode(codeToRevoke.code) : ''}"? Ele não poderá mais ser utilizado.`}
            confirmLabel="Revogar"
            onConfirm={() => {
              if (codeToRevoke) {
                revokeInviteCodeMutation.mutate(codeToRevoke.id);
              }
            }}
            onCancel={() => setCodeToRevoke(null)}
            isLoading={revokeInviteCodeMutation.isPending}
          />
        </>
      )}
    </Box>
  );
};
