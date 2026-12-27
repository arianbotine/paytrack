import { useMemo, useState } from 'react';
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
  TableSortLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  Chip,
  Menu,
  MenuItem,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
  CircularProgress,
  alpha,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Edit from '@mui/icons-material/Edit';
import LinkIcon from '@mui/icons-material/Link';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import CloseIcon from '@mui/icons-material/Close';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { EmptyState } from '@/shared/components/EmptyState';
import { TableSkeleton } from '@/shared/components/TableSkeleton';
import { formatLocalDatetime } from '@/shared/utils/dateUtils';

interface UserOrganizationItem {
  id: string;
  name: string;
  role: string;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  isSystemAdmin: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  organizations: UserOrganizationItem[];
}

interface Organization {
  id: string;
  name: string;
}

type SortField = 'lastLoginAt' | 'createdAt';
type SortDirection = 'asc' | 'desc';

interface DissociateTarget {
  user: AdminUser;
  org: UserOrganizationItem;
}

interface ApiErrorShape {
  response?: {
    data?: {
      message?: string | string[];
    };
  };
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  const message = (err as ApiErrorShape)?.response?.data?.message;
  if (Array.isArray(message)) {
    return message.join(', ') || fallback;
  }
  return message || fallback;
}

function compareNullableLastLogin(
  a: AdminUser,
  b: AdminUser,
  direction: SortDirection
): number {
  const aTime = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : null;
  const bTime = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : null;

  if (aTime === null && bTime === null) {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  }
  if (aTime === null) return 1;
  if (bTime === null) return -1;

  const diff = direction === 'desc' ? bTime - aTime : aTime - bTime;
  if (diff !== 0) return diff;

  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

const createUserSchema = z
  .object({
    name: z.string().min(1, 'Nome é obrigatório').max(100),
    email: z.string().email('E-mail inválido'),
    password: z.string().min(1, 'Senha é obrigatória'),
    confirmPassword: z.string().optional(),
  })
  .refine(
    data => {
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

type CreateUserFormData = z.infer<typeof createUserSchema>;

const updateUserSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório').max(100),
  email: z.string().email('E-mail inválido'),
  password: z.string().optional(),
});

type UpdateUserFormData = z.infer<typeof updateUserSchema>;

interface AssociateFormData {
  organizationId: string;
  role: string;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore(state => state.user);
  const showNotification = useUIStore(state => state.showNotification);

  const [sortField, setSortField] = useState<SortField>('lastLoginAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const [openCreateDialog, setOpenCreateDialog] = useState(false);
  const [openEditDialog, setOpenEditDialog] = useState(false);
  const [openAssociateDialog, setOpenAssociateDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [error, setError] = useState('');

  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [menuUser, setMenuUser] = useState<AdminUser | null>(null);

  const [dissociateTarget, setDissociateTarget] =
    useState<DissociateTarget | null>(null);
  const [inactivateTarget, setInactivateTarget] = useState<AdminUser | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  const {
    register: registerCreate,
    handleSubmit: handleSubmitCreate,
    reset: resetCreate,
    watch: watchCreate,
    control: controlCreate,
    formState: { errors: createErrors },
  } = useForm<CreateUserFormData>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const {
    register: registerUpdate,
    handleSubmit: handleSubmitUpdate,
    reset: resetUpdate,
    formState: { errors: updateErrors },
  } = useForm<UpdateUserFormData>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  const passwordValue = watchCreate('password');
  const {
    control: controlAssociate,
    handleSubmit: handleSubmitAssociate,
    reset: resetAssociate,
  } = useForm<AssociateFormData>({
    defaultValues: { organizationId: '', role: 'VIEWER' },
  });

  const {
    data: users,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => {
      const response = await api.get('/admin/users');
      return response.data as AdminUser[];
    },
    retry: 1,
    retryDelay: 1000,
  });

  const { data: organizations } = useQuery({
    queryKey: ['admin-organizations'],
    queryFn: async () => {
      const response = await api.get('/admin/organizations');
      return response.data as Organization[];
    },
    retry: 1,
    retryDelay: 1000,
  });

  const sortedUsers = useMemo(() => {
    if (!users) return [];
    const list = [...users];
    list.sort((a, b) => {
      if (sortField === 'lastLoginAt') {
        return compareNullableLastLogin(a, b, sortDirection);
      }
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return sortDirection === 'desc' ? bTime - aTime : aTime - bTime;
    });
    return list;
  }, [users, sortField, sortDirection]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const createMutation = useMutation({
    mutationFn: async (data: Omit<CreateUserFormData, 'confirmPassword'>) => {
      return api.post('/admin/users', { ...data, role: 'VIEWER' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setOpenCreateDialog(false);
      resetCreate();
      setError('');
      showNotification('Usuário criado com sucesso', 'success');
    },
    onError: err => {
      const message = extractApiErrorMessage(err, 'Erro ao criar usuário');
      setError(message);
      showNotification(message, 'error');
    },
  });

  const associateMutation = useMutation({
    mutationFn: async (data: AssociateFormData) => {
      return api.post(
        `/admin/users/${selectedUser?.id}/organizations/${data.organizationId}`,
        { role: data.role }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setOpenAssociateDialog(false);
      setSelectedUser(null);
      resetAssociate();
      setError('');
      showNotification('Organização associada com sucesso', 'success');
    },
    onError: err => {
      const message = extractApiErrorMessage(err, 'Erro ao associar usuário');
      setError(message);
      showNotification(message, 'error');
    },
  });

  const dissociateMutation = useMutation({
    mutationFn: async ({ user, org }: DissociateTarget) => {
      return api.delete(`/admin/users/${user.id}/organizations/${org.id}`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setDissociateTarget(null);
      showNotification(
        `Vínculo com "${variables.org.name}" removido com sucesso`,
        'success'
      );
    },
    onError: err => {
      const message = extractApiErrorMessage(
        err,
        'Erro ao remover organização do usuário'
      );
      setDissociateTarget(null);
      showNotification(message, 'error');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: UpdateUserFormData) => {
      return api.patch(`/admin/users/${selectedUser?.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setOpenEditDialog(false);
      setSelectedUser(null);
      resetUpdate();
      setError('');
      showNotification('Usuário atualizado com sucesso', 'success');
    },
    onError: err => {
      const message = extractApiErrorMessage(err, 'Erro ao atualizar usuário');
      setError(message);
      showNotification(message, 'error');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({
      user,
      isActive,
    }: {
      user: AdminUser;
      isActive: boolean;
    }) => {
      return api.patch(`/admin/users/${user.id}`, { isActive });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setInactivateTarget(null);
      showNotification(
        variables.isActive
          ? `Usuário "${variables.user.name}" reativado com sucesso`
          : `Usuário "${variables.user.name}" inativado com sucesso`,
        'success'
      );
    },
    onError: err => {
      const message = extractApiErrorMessage(
        err,
        'Erro ao alterar status do usuário'
      );
      setInactivateTarget(null);
      showNotification(message, 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (user: AdminUser) => {
      return api.delete(`/admin/users/${user.id}`);
    },
    onSuccess: (_data, user) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setDeleteTarget(null);
      showNotification(
        `Usuário "${user.name}" excluído permanentemente`,
        'success'
      );
    },
    onError: err => {
      const message = extractApiErrorMessage(
        err,
        'Erro ao excluir usuário permanentemente'
      );
      setDeleteTarget(null);
      showNotification(message, 'error');
    },
  });

  const onSubmitCreate = (data: CreateUserFormData) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { confirmPassword: _confirmPassword, ...userData } = data;
    createMutation.mutate(userData);
  };

  const onSubmitAssociate = (data: AssociateFormData) => {
    associateMutation.mutate(data);
  };

  const onSubmitUpdate = (data: UpdateUserFormData) => {
    const updateData = data.password ? data : { ...data, password: undefined };
    updateMutation.mutate(updateData);
  };

  const handleOpenMenu = (
    event: React.MouseEvent<HTMLElement>,
    user: AdminUser
  ) => {
    setMenuAnchorEl(event.currentTarget);
    setMenuUser(user);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
    setMenuUser(null);
  };

  const handleCloseCreateDialog = () => {
    setOpenCreateDialog(false);
    resetCreate();
    setError('');
  };

  const handleCloseEditDialog = () => {
    setOpenEditDialog(false);
    setSelectedUser(null);
    resetUpdate();
    setError('');
  };

  const handleCloseAssociateDialog = () => {
    setOpenAssociateDialog(false);
    setSelectedUser(null);
    resetAssociate();
    setError('');
  };

  const handleOpenEdit = (user: AdminUser) => {
    handleCloseMenu();
    setSelectedUser(user);
    resetUpdate({ name: user.name, email: user.email, password: '' });
    setOpenEditDialog(true);
    setError('');
  };

  const handleOpenAssociate = (user: AdminUser) => {
    handleCloseMenu();
    setSelectedUser(user);
    resetAssociate({ organizationId: '', role: 'VIEWER' });
    setOpenAssociateDialog(true);
    setError('');
  };

  const handleToggleStatusAction = (user: AdminUser) => {
    handleCloseMenu();
    if (user.isActive) {
      setInactivateTarget(user);
    } else {
      toggleStatusMutation.mutate({ user, isActive: true });
    }
  };

  const handleDeleteAction = (user: AdminUser) => {
    handleCloseMenu();
    setDeleteTarget(user);
  };

  const isMenuUserSelf = Boolean(menuUser && menuUser.id === currentUser?.id);

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          flexWrap: 'wrap',
          mb: 3,
        }}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight="bold">
            Usuários
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Gerencie acessos, vínculos organizacionais e ciclo de vida das
            contas
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => {
            setError('');
            setOpenCreateDialog(true);
          }}
        >
          Novo Usuário
        </Button>
      </Box>

      <Card>
        {isError ? (
          <EmptyState
            variant="error"
            title="Erro ao carregar usuários"
            description="Não foi possível carregar a lista de usuários do sistema."
            actionLabel="Tentar novamente"
            onAction={() => refetch()}
          />
        ) : !isLoading && sortedUsers.length === 0 ? (
          <EmptyState
            title="Nenhum usuário cadastrado"
            description="Crie o primeiro usuário para gerenciar acessos e vínculos organizacionais."
            actionLabel="Novo Usuário"
            onAction={() => setOpenCreateDialog(true)}
          />
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Nome</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Organizações</TableCell>
                  <TableCell
                    sortDirection={
                      sortField === 'createdAt' ? sortDirection : false
                    }
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    <TableSortLabel
                      active={sortField === 'createdAt'}
                      direction={
                        sortField === 'createdAt' ? sortDirection : 'desc'
                      }
                      onClick={() => handleSort('createdAt')}
                    >
                      Cadastro
                    </TableSortLabel>
                  </TableCell>
                  <TableCell
                    sortDirection={
                      sortField === 'lastLoginAt' ? sortDirection : false
                    }
                    sx={{ whiteSpace: 'nowrap' }}
                  >
                    <TableSortLabel
                      active={sortField === 'lastLoginAt'}
                      direction={
                        sortField === 'lastLoginAt' ? sortDirection : 'desc'
                      }
                      onClick={() => handleSort('lastLoginAt')}
                    >
                      Último acesso
                    </TableSortLabel>
                  </TableCell>
                  <TableCell align="right">Ações</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading ? (
                  <TableSkeleton rows={5} columns={7} />
                ) : (
                  sortedUsers.map(user => (
                    <TableRow
                      key={user.id}
                      hover
                      sx={{
                        opacity: user.isActive ? 1 : 0.72,
                      }}
                    >
                      <TableCell>
                        <Box
                          sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                        >
                          <Typography variant="body2" fontWeight={500}>
                            {user.name}
                          </Typography>
                          {user.isSystemAdmin && (
                            <Chip
                              label="Admin"
                              size="small"
                              variant="outlined"
                              sx={{
                                height: 20,
                                fontSize: '0.7rem',
                                color: 'text.secondary',
                                borderColor: 'divider',
                              }}
                            />
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {user.email}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip
                          label={user.isActive ? 'Ativo' : 'Inativo'}
                          size="small"
                          sx={theme =>
                            user.isActive
                              ? {
                                  height: 22,
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  bgcolor: alpha(
                                    theme.palette.success.main,
                                    0.12
                                  ),
                                  color: theme.palette.success.dark,
                                }
                              : {
                                  height: 22,
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  bgcolor: alpha(
                                    theme.palette.text.secondary,
                                    0.12
                                  ),
                                  color: theme.palette.text.secondary,
                                }
                          }
                        />
                      </TableCell>
                      <TableCell>
                        {user.organizations.length > 0 ? (
                          <Box
                            sx={{
                              display: 'flex',
                              gap: 0.5,
                              flexWrap: 'wrap',
                            }}
                          >
                            {user.organizations.map(org => (
                              <Chip
                                key={org.id}
                                label={`${org.name} (${org.role})`}
                                size="small"
                                variant="outlined"
                                onDelete={() =>
                                  setDissociateTarget({ user, org })
                                }
                                deleteIcon={
                                  <Tooltip title={`Remover de ${org.name}`}>
                                    <CloseIcon fontSize="small" />
                                  </Tooltip>
                                }
                              />
                            ))}
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Sem organização
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell
                        sx={{
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <Typography
                          variant="body2"
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatLocalDatetime(user.createdAt)}
                        </Typography>
                      </TableCell>
                      <TableCell
                        sx={{
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {user.lastLoginAt ? (
                          <Typography
                            variant="body2"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {formatLocalDatetime(user.lastLoginAt)}
                          </Typography>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Nunca acessou
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          aria-label={`Ações para ${user.name}`}
                          onClick={event => handleOpenMenu(event, user)}
                        >
                          <MoreVertIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <Menu
        anchorEl={menuAnchorEl}
        open={Boolean(menuAnchorEl && menuUser)}
        onClose={handleCloseMenu}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {menuUser && (
          <MenuItem onClick={() => handleOpenEdit(menuUser)}>
            <ListItemIcon>
              <Edit fontSize="small" />
            </ListItemIcon>
            <ListItemText>Editar</ListItemText>
          </MenuItem>
        )}
        {menuUser && (
          <MenuItem onClick={() => handleOpenAssociate(menuUser)}>
            <ListItemIcon>
              <LinkIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Associar organização</ListItemText>
          </MenuItem>
        )}
        {menuUser && !isMenuUserSelf && (
          <MenuItem
            onClick={() => handleToggleStatusAction(menuUser)}
            disabled={toggleStatusMutation.isPending}
          >
            <ListItemIcon>
              {menuUser.isActive ? (
                <BlockIcon fontSize="small" />
              ) : (
                <CheckCircleOutlineIcon fontSize="small" />
              )}
            </ListItemIcon>
            <ListItemText>
              {menuUser.isActive ? 'Inativar usuário' : 'Reativar usuário'}
            </ListItemText>
          </MenuItem>
        )}
        {menuUser && !menuUser.isSystemAdmin && <Divider />}
        {menuUser && !menuUser.isSystemAdmin && (
          <MenuItem
            onClick={() => handleDeleteAction(menuUser)}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'error.main' }}>
              <DeleteForeverIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Excluir permanentemente</ListItemText>
          </MenuItem>
        )}
      </Menu>

      <Dialog
        open={openCreateDialog}
        onClose={handleCloseCreateDialog}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSubmitCreate(onSubmitCreate)}>
          <DialogTitle>Novo Usuário</DialogTitle>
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
              error={!!createErrors.name}
              helperText={createErrors.name?.message}
              {...registerCreate('name')}
            />
            <TextField
              fullWidth
              label="Email"
              type="email"
              margin="normal"
              required
              error={!!createErrors.email}
              helperText={createErrors.email?.message}
              {...registerCreate('email')}
            />
            <Controller
              name="password"
              control={controlCreate}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label="Senha"
                  type="password"
                  margin="normal"
                  required
                  error={!!createErrors.password}
                  helperText={createErrors.password?.message}
                />
              )}
            />
            {passwordValue && passwordValue.length > 0 && (
              <Controller
                name="confirmPassword"
                control={controlCreate}
                render={({ field }) => (
                  <TextField
                    {...field}
                    fullWidth
                    label="Confirmar Senha"
                    type="password"
                    margin="normal"
                    required
                    error={!!createErrors.confirmPassword}
                    helperText={createErrors.confirmPassword?.message}
                  />
                )}
              />
            )}
          </DialogContent>
          <DialogActions>
            <Button
              onClick={handleCloseCreateDialog}
              disabled={createMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={createMutation.isPending}
              startIcon={
                createMutation.isPending ? <CircularProgress size={16} /> : null
              }
            >
              Criar
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={openEditDialog}
        onClose={handleCloseEditDialog}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSubmitUpdate(onSubmitUpdate)}>
          <DialogTitle>Editar Usuário</DialogTitle>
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
              error={!!updateErrors.name}
              helperText={updateErrors.name?.message}
              {...registerUpdate('name')}
            />
            <TextField
              fullWidth
              label="Email"
              type="email"
              margin="normal"
              required
              error={!!updateErrors.email}
              helperText={updateErrors.email?.message}
              {...registerUpdate('email')}
            />
            <TextField
              fullWidth
              label="Nova Senha"
              type="password"
              margin="normal"
              error={!!updateErrors.password}
              helperText={updateErrors.password?.message}
              {...registerUpdate('password')}
            />
          </DialogContent>
          <DialogActions>
            <Button
              onClick={handleCloseEditDialog}
              disabled={updateMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={updateMutation.isPending}
              startIcon={
                updateMutation.isPending ? <CircularProgress size={16} /> : null
              }
            >
              Salvar
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={openAssociateDialog}
        onClose={handleCloseAssociateDialog}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSubmitAssociate(onSubmitAssociate)}>
          <DialogTitle>Associar Usuário a Organização</DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            {selectedUser && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Usuário: {selectedUser.name} ({selectedUser.email})
              </Typography>
            )}
            <Controller
              name="organizationId"
              control={controlAssociate}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  select
                  label="Organização"
                  margin="normal"
                  required
                >
                  {organizations?.map(org => (
                    <MenuItem key={org.id} value={org.id}>
                      {org.name}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Controller
              name="role"
              control={controlAssociate}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  select
                  label="Permissão"
                  margin="normal"
                  required
                >
                  <MenuItem value="OWNER">OWNER</MenuItem>
                  <MenuItem value="ADMIN">ADMIN</MenuItem>
                  <MenuItem value="ACCOUNTANT">ACCOUNTANT</MenuItem>
                  <MenuItem value="VIEWER">VIEWER</MenuItem>
                </TextField>
              )}
            />
          </DialogContent>
          <DialogActions>
            <Button
              onClick={handleCloseAssociateDialog}
              disabled={associateMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={associateMutation.isPending}
              startIcon={
                associateMutation.isPending ? (
                  <CircularProgress size={16} />
                ) : null
              }
            >
              Associar
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(dissociateTarget)}
        title="Remover organização"
        message={
          dissociateTarget
            ? `Deseja remover o vínculo de "${dissociateTarget.user.name}" com a organização "${dissociateTarget.org.name}"? O acesso a esta organização será revogado imediatamente.`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={() => {
          if (dissociateTarget) {
            dissociateMutation.mutate(dissociateTarget);
          }
        }}
        onCancel={() => setDissociateTarget(null)}
        isLoading={dissociateMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(inactivateTarget)}
        title="Inativar usuário"
        message={
          inactivateTarget
            ? `Deseja inativar "${inactivateTarget.name}" (${inactivateTarget.email})? O acesso será bloqueado imediatamente na próxima requisição. Esta ação é reversível e a conta poderá ser reativada a qualquer momento.`
            : ''
        }
        confirmLabel="Inativar"
        onConfirm={() => {
          if (inactivateTarget) {
            toggleStatusMutation.mutate({
              user: inactivateTarget,
              isActive: false,
            });
          }
        }}
        onCancel={() => setInactivateTarget(null)}
        isLoading={toggleStatusMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir usuário permanentemente"
        message={
          deleteTarget
            ? `Esta ação é irreversível. A conta de "${deleteTarget.name}" (${deleteTarget.email}), seus vínculos organizacionais e sessões de login social serão removidos definitivamente, preservando o histórico financeiro e de auditoria. Para um bloqueio temporário e reversível, utilize "Inativar usuário".`
            : ''
        }
        confirmLabel="Excluir permanentemente"
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
        isLoading={deleteMutation.isPending}
      />
    </Container>
  );
}
