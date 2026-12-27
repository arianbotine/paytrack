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
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import Business from '@mui/icons-material/Business';
import AdminPanelSettings from '@mui/icons-material/AdminPanelSettings';
import Logout from '@mui/icons-material/Logout';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ArrowBack from '@mui/icons-material/ArrowBack';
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

  const [createOrgStep, setCreateOrgStep] = useState(false);
  const [validatedCode, setValidatedCode] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgDocument, setOrgDocument] = useState('');
  const [orgError, setOrgError] = useState('');
  const [codeExpiredInStepTwo, setCodeExpiredInStepTwo] = useState(false);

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
  const canContinue =
    cleanCode.length === INVITE_CODE_LENGTH && !redeemLoading && !loading;

  const finalizeSession = (
    updatedUser: any,
    accessToken: string,
    message: string
  ) => {
    setAuth(updatedUser, accessToken);
    saveLastUser({
      email: updatedUser.email,
      name: updatedUser.name,
      organizationName: updatedUser.currentOrganization?.name,
    });
    showNotification(message, 'success');
    navigate(returnPath, { replace: true });
  };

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

  const handleResetToCodeStep = () => {
    setCreateOrgStep(false);
    setValidatedCode('');
    setOrgName('');
    setOrgDocument('');
    setOrgError('');
    setCodeExpiredInStepTwo(false);
    setRedeemError('');
  };

  const mapRedeemError = (err: any): {
    severity: 'error' | 'warning';
    message: string;
    status?: number;
  } => {
    const status = err.response?.status;
    const message = err.response?.data?.message;
    if (status === 409) {
      return {
        severity: 'warning',
        message: message || 'Você já faz parte desta organização.',
        status,
      };
    }
    if (status === 429) {
      return {
        severity: 'error',
        message:
          message ||
          'Muitas tentativas. Aguarde um instante antes de tentar novamente.',
        status,
      };
    }
    return {
      severity: 'error',
      message:
        message || 'Código de acesso inválido, expirado ou já utilizado.',
      status,
    };
  };

  const handleInspectSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (cleanCode.length !== INVITE_CODE_LENGTH) {
      setRedeemSeverity('error');
      setRedeemError('Informe os 6 caracteres do código de acesso.');
      return;
    }

    setRedeemLoading(true);
    setRedeemError('');

    try {
      const inspection = await inviteCodesApi.inspectCode(cleanCode);

      if (inspection.purpose === 'CREATE_ORGANIZATION') {
        setValidatedCode(cleanCode);
        setOrgName('');
        setOrgDocument('');
        setOrgError('');
        setCodeExpiredInStepTwo(false);
        setCreateOrgStep(true);
        return;
      }

      const { user: updatedUser, accessToken } =
        await inviteCodesApi.redeemCode({ code: cleanCode });

      const orgNameResult =
        updatedUser.currentOrganization?.name || 'a organização';
      const roleLabel = updatedUser.currentOrganization?.role
        ? getRoleLabel(updatedUser.currentOrganization.role)
        : '';

      finalizeSession(
        updatedUser,
        accessToken,
        roleLabel
          ? `Você entrou em ${orgNameResult} como ${roleLabel}.`
          : `Você entrou em ${orgNameResult}.`
      );
    } catch (err: any) {
      const mapped = mapRedeemError(err);
      setRedeemSeverity(mapped.severity);
      setRedeemError(mapped.message);
    } finally {
      setRedeemLoading(false);
    }
  };

  const handleCreateOrgSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = orgName.trim();
    if (!trimmedName) {
      setOrgError('Informe o nome da sua organização.');
      return;
    }

    setRedeemLoading(true);
    setOrgError('');
    setCodeExpiredInStepTwo(false);

    try {
      const { user: updatedUser, accessToken } =
        await inviteCodesApi.redeemCode({
          code: validatedCode,
          organizationName: trimmedName,
          document: orgDocument.trim() || undefined,
        });

      finalizeSession(
        updatedUser,
        accessToken,
        `Organização "${updatedUser.currentOrganization?.name || trimmedName}" criada! Você entrou como Proprietário.`
      );
    } catch (err: any) {
      const mapped = mapRedeemError(err);
      setOrgError(mapped.message);
      if (mapped.status === 400) {
        setCodeExpiredInStepTwo(true);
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

  const renderCodeFlow = (autoFocus: boolean) => {
    if (createOrgStep) {
      return (
        <Box component="form" onSubmit={handleCreateOrgSubmit} noValidate>
          <Stack spacing={2.5}>
            <Box
              sx={{
                p: 1.5,
                borderRadius: 1.5,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'action.hover',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <VpnKeyOutlined fontSize="small" color="primary" />
                <Typography
                  variant="body2"
                  sx={{
                    fontFamily:
                      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                  }}
                >
                  {formatInviteCode(validatedCode)}
                </Typography>
              </Stack>
              <Chip label="Proprietário" color="primary" size="small" />
            </Box>

            <Box>
              <Typography variant="h6" component="h2" fontWeight="bold">
                Configure sua organização
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Defina os dados iniciais da empresa. Você poderá completar o
                restante depois nas configurações.
              </Typography>
            </Box>

            {orgError && (
              <Alert
                severity="error"
                action={
                  codeExpiredInStepTwo ? (
                    <Button
                      color="inherit"
                      size="small"
                      onClick={handleResetToCodeStep}
                    >
                      Novo código
                    </Button>
                  ) : undefined
                }
              >
                {orgError}
              </Alert>
            )}

            <TextField
              fullWidth
              label="Nome da organização"
              placeholder="Ex.: Clínica Horizonte Ltda"
              value={orgName}
              onChange={event => {
                setOrgName(event.target.value);
                if (orgError) setOrgError('');
              }}
              required
              autoFocus
              disabled={redeemLoading}
              inputProps={{ maxLength: 150 }}
            />

            <TextField
              fullWidth
              label="CNPJ"
              placeholder="00.000.000/0001-00"
              value={orgDocument}
              onChange={event => {
                setOrgDocument(event.target.value);
                if (orgError) setOrgError('');
              }}
              disabled={redeemLoading}
              helperText="Opcional. Pode ser adicionado depois nas configurações."
              inputProps={{ maxLength: 32 }}
            />

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={redeemLoading || !orgName.trim()}
              endIcon={
                redeemLoading ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  <ArrowForward />
                )
              }
            >
              {redeemLoading
                ? 'Criando organização...'
                : 'Criar organização e entrar'}
            </Button>

            <Button
              type="button"
              fullWidth
              variant="text"
              size="small"
              startIcon={<ArrowBack />}
              onClick={handleResetToCodeStep}
              disabled={redeemLoading}
            >
              Usar outro código
            </Button>
          </Stack>
        </Box>
      );
    }

    return (
      <Box component="form" onSubmit={handleInspectSubmit} noValidate>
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
          helperText="Digite ou cole o código de 6 caracteres para entrar em uma organização ou criar a sua."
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
          disabled={!canContinue}
          sx={{ mt: 2.5 }}
          endIcon={
            redeemLoading ? (
              <CircularProgress size={20} color="inherit" />
            ) : (
              <ArrowForward />
            )
          }
        >
          {redeemLoading ? 'Validando código...' : 'Continuar'}
        </Button>
      </Box>
    );
  };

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
      <Card sx={{ maxWidth: 500, width: '100%', borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          {isEmptyOnboarding ? (
            <>
              {!createOrgStep && (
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
                    caracteres para entrar em uma organização ou criar a sua.
                  </Typography>
                </Box>
              )}

              {renderCodeFlow(true)}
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
                    onClick={() => {
                      setShowJoinByCode(prev => {
                        if (prev) handleResetToCodeStep();
                        return !prev;
                      });
                    }}
                  >
                    Usar código de acesso
                  </Button>
                  <Collapse in={showJoinByCode} unmountOnExit>
                    <Box sx={{ mt: 2 }}>{renderCodeFlow(false)}</Box>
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
