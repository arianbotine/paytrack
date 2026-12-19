import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import Business from '@mui/icons-material/Business';
import AdminPanelSettings from '@mui/icons-material/AdminPanelSettings';
import Logout from '@mui/icons-material/Logout';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ExpandLess from '@mui/icons-material/ExpandLess';
import { api } from '@/lib/api';
import { isAuthenticated, useAuthStore } from '@/lib/stores/authStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { saveLastUser } from '@/lib/lastUserStorage';
import { LoadingOverlay } from '@/shared/components';
import { inviteCodesApi } from '@/features/invite-codes/inviteCodesApi';
import {
  INVITE_CODE_LENGTH,
  formatInviteCode,
  getRoleChipColor,
  getRoleLabel,
  sanitizeInviteCodeInput,
} from '@/features/invite-codes/inviteCodeUtils';
import { sanitizeReturnPath } from '../utils/resolvePostAuthRoute';

export function SelectOrganizationPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setAuth, logout } = useAuthStore();
  const isBootstrapping = useAuthStore(state => state.isBootstrapping);
  const authenticated = useAuthStore(isAuthenticated);
  const showNotification = useUIStore(state => state.showNotification);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [rawCode, setRawCode] = useState('');
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemError, setRedeemError] = useState('');
  const [redeemSeverity, setRedeemSeverity] = useState<'error' | 'warning'>(
    'error'
  );
  const [showJoinByCode, setShowJoinByCode] = useState(false);

  if (isBootstrapping) {
    return <LoadingOverlay open />;
  }

  if (!authenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  const returnPath = sanitizeReturnPath(
    (location.state as { from?: unknown } | null)?.from,
    '/dashboard'
  );

  const organizations = user.availableOrganizations || [];
  const isEmptyOnboarding = organizations.length === 0 && !user.isSystemAdmin;
  const firstName = user.name?.trim().split(/\s+/)[0] || 'visitante';
  const cleanCode = sanitizeInviteCodeInput(rawCode);
  const canRedeem =
    cleanCode.length === INVITE_CODE_LENGTH && !redeemLoading && !loading;

  const handleSelectOrganization = async (organizationId: string) => {
    setLoading(true);
    setError('');

    try {
      const response = await api.post('/auth/select-organization', {
        organizationId,
      });
      const { user: updatedUser, accessToken } = response.data;
      setAuth(updatedUser, accessToken);
      saveLastUser({
        email: updatedUser.email,
        name: updatedUser.name,
        organizationName: updatedUser.currentOrganization?.name,
      });
      navigate(returnPath, { replace: true });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Erro ao selecionar organização');
    } finally {
      setLoading(false);
    }
  };

  const handleCodeChange = (value: string) => {
    const sanitized = sanitizeInviteCodeInput(value);
    setRawCode(formatInviteCode(sanitized));
    if (redeemError) {
      setRedeemError('');
    }
  };

  const handleRedeemSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (cleanCode.length !== INVITE_CODE_LENGTH) {
      setRedeemSeverity('error');
      setRedeemError('Informe os 6 caracteres do código de acesso.');
      return;
    }

    setRedeemLoading(true);
    setRedeemError('');

    try {
      const { user: updatedUser, accessToken } =
        await inviteCodesApi.redeemCode(cleanCode);
      setAuth(updatedUser, accessToken);
      saveLastUser({
        email: updatedUser.email,
        name: updatedUser.name,
        organizationName: updatedUser.currentOrganization?.name,
      });

      const orgName =
        updatedUser.currentOrganization?.name || 'a organização';
      const roleLabel = updatedUser.currentOrganization?.role
        ? getRoleLabel(updatedUser.currentOrganization.role)
        : '';

      showNotification(
        roleLabel
          ? `Você entrou em ${orgName} como ${roleLabel}.`
          : `Você entrou em ${orgName}.`,
        'success'
      );
      navigate(returnPath, { replace: true });
    } catch (err: any) {
      const status = err.response?.status;
      const message = err.response?.data?.message;
      if (status === 409) {
        setRedeemSeverity('warning');
        setRedeemError(message || 'Você já faz parte desta organização.');
      } else if (status === 429) {
        setRedeemSeverity('error');
        setRedeemError(
          message ||
            'Muitas tentativas. Aguarde um instante antes de tentar novamente.'
        );
      } else {
        setRedeemSeverity('error');
        setRedeemError(
          message || 'Código de acesso inválido, expirado ou já utilizado.'
        );
      }
    } finally {
      setRedeemLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.error('Erro ao fazer logout:', err);
    } finally {
      logout();
      navigate('/login');
    }
  };

  const renderRedeemForm = (autoFocus: boolean) => (
    <Box component="form" onSubmit={handleRedeemSubmit} noValidate>
      {redeemError && (
        <Alert severity={redeemSeverity} sx={{ mb: 2 }}>
          {redeemError}
        </Alert>
      )}

      <TextField
        fullWidth
        label="Código de acesso"
        placeholder="ABC-DEF"
        value={rawCode}
        onChange={event => handleCodeChange(event.target.value)}
        autoFocus={autoFocus}
        disabled={redeemLoading}
        helperText="Digite ou cole o código de 6 caracteres fornecido pelo responsável."
        inputProps={{
          maxLength: 7,
          autoCapitalize: 'characters',
          autoCorrect: 'off',
          spellCheck: false,
          'aria-label': 'Código de acesso de 6 caracteres',
          style: {
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '1.5rem',
            fontWeight: 700,
            letterSpacing: '0.24em',
            textAlign: 'center',
            textTransform: 'uppercase',
          },
        }}
      />

      <Button
        type="submit"
        fullWidth
        variant="contained"
        size="large"
        disabled={!canRedeem}
        sx={{ mt: 2.5 }}
        endIcon={
          redeemLoading ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            <ArrowForward />
          )
        }
      >
        {redeemLoading ? 'Validando código...' : 'Entrar na organização'}
      </Button>
    </Box>
  );

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        p: 2,
      }}
    >
      <Card sx={{ maxWidth: 500, width: '100%' }}>
        <CardContent sx={{ p: 4 }}>
          {isEmptyOnboarding ? (
            <>
              <Box sx={{ textAlign: 'center', mb: 3.5 }}>
                <Box
                  sx={{
                    width: 52,
                    height: 52,
                    borderRadius: 2,
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 2,
                  }}
                >
                  <VpnKeyOutlined fontSize="medium" />
                </Box>
                <Typography variant="h5" component="h1" fontWeight="bold">
                  Olá, {firstName}!
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1 }}
                >
                  Sua conta está pronta. Insira o código de acesso de 6
                  caracteres fornecido pelo proprietário da organização para
                  começar.
                </Typography>
              </Box>

              {renderRedeemForm(true)}
            </>
          ) : (
            <>
              <Box sx={{ textAlign: 'center', mb: 4 }}>
                <Typography variant="h5" component="h1" fontWeight="bold">
                  Selecione uma Organização
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1 }}
                >
                  {organizations.length > 0
                    ? 'Escolha qual organização deseja acessar agora'
                    : 'Acesse o painel administrativo para gerenciar organizações'}
                </Typography>
              </Box>

              {error && (
                <Alert severity="error" sx={{ mb: 3 }}>
                  {error}
                </Alert>
              )}

              {organizations.length === 0 && user.isSystemAdmin && (
                <Alert severity="info" sx={{ mb: 3 }}>
                  Nenhuma organização cadastrada no sistema. Acesse o painel
                  admin para criar uma organização.
                </Alert>
              )}

              {organizations.length > 0 && user.isSystemAdmin && (
                <Alert severity="info" sx={{ mb: 3 }}>
                  Como administrador do sistema, você pode acessar o painel
                  admin sem selecionar uma organização.
                </Alert>
              )}

              <List disablePadding>
                {organizations.map(org => (
                  <ListItem key={org.id} disablePadding sx={{ mb: 1 }}>
                    <ListItemButton
                      onClick={() => handleSelectOrganization(org.id)}
                      disabled={loading}
                      sx={{
                        border: 1,
                        borderColor: 'divider',
                        borderRadius: 1,
                        '&:hover': {
                          borderColor: 'primary.main',
                        },
                      }}
                    >
                      <Business sx={{ mr: 2, color: 'primary.main' }} />
                      <ListItemText
                        primary={org.name}
                        secondary={`Permissão: ${getRoleLabel(org.role)}`}
                      />
                      <Chip
                        label={getRoleLabel(org.role)}
                        size="small"
                        color={getRoleChipColor(org.role)}
                      />
                    </ListItemButton>
                  </ListItem>
                ))}
              </List>

              {loading && (
                <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
                  <CircularProgress />
                </Box>
              )}

              {!user.isSystemAdmin && organizations.length > 0 && (
                <Box sx={{ mt: 3 }}>
                  <Divider sx={{ mb: 2 }} />
                  <Button
                    fullWidth
                    variant="text"
                    size="small"
                    startIcon={<VpnKeyOutlined />}
                    endIcon={showJoinByCode ? <ExpandLess /> : <ExpandMore />}
                    onClick={() => setShowJoinByCode(prev => !prev)}
                  >
                    Entrar em outra organização com código
                  </Button>
                  <Collapse in={showJoinByCode} unmountOnExit>
                    <Box sx={{ mt: 2 }}>{renderRedeemForm(false)}</Box>
                  </Collapse>
                </Box>
              )}

              {user.isSystemAdmin && (
                <Box sx={{ mt: 3, display: 'flex', justifyContent: 'center' }}>
                  <Button
                    variant="outlined"
                    startIcon={<AdminPanelSettings />}
                    onClick={() => navigate('/admin')}
                    fullWidth
                  >
                    Ir para Painel Admin
                  </Button>
                </Box>
              )}
            </>
          )}

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'center' }}>
            <Button
              variant="text"
              color="secondary"
              startIcon={<Logout />}
              onClick={handleLogout}
              fullWidth
            >
              Sair do Sistema
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
