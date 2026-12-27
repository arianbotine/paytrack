import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Check from '@mui/icons-material/Check';
import ShareOutlined from '@mui/icons-material/ShareOutlined';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { inviteCodesApi } from '../inviteCodesApi';
import {
  EXPIRATION_PRESETS,
  MAX_EXPIRES_IN_MINUTES,
  ROLE_OPTIONS,
  buildInviteShareText,
  copyTextToClipboard,
  formatExpirationLocal,
  formatInviteCode,
  formatRelativeExpiration,
  getRoleChipColor,
  getRoleLabel,
  type InviteCodeItem,
  type InviteCodePurpose,
  type InviteCodeRole,
} from '../inviteCodeUtils';

export interface SelectableOrganization {
  id: string;
  name: string;
  isActive: boolean;
  maxUsers?: number | null;
  activeUsersCount?: number;
  activeCodesCount?: number;
}

interface GenerateInviteCodeDialogProps {
  open: boolean;
  onClose: () => void;
  mode: 'organization' | 'admin';
  organizations?: SelectableOrganization[];
  initialOrganizationId?: string;
  organizationName?: string;
  onCreated?: (invite: InviteCodeItem) => void;
}

export function GenerateInviteCodeDialog({
  open,
  onClose,
  mode,
  organizations = [],
  initialOrganizationId,
  organizationName,
  onCreated,
}: Readonly<GenerateInviteCodeDialogProps>) {
  const queryClient = useQueryClient();

  const activeOrganizations = organizations.filter(org => org.isActive);

  const [purpose, setPurpose] =
    useState<InviteCodePurpose>('JOIN_ORGANIZATION');
  const [selectedOrgId, setSelectedOrgId] = useState(
    initialOrganizationId || ''
  );
  const [role, setRole] = useState<InviteCodeRole>('VIEWER');
  const [initialMaxUsers, setInitialMaxUsers] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<number | 'custom'>(120);
  const [customUnit, setCustomUnit] = useState<'minutes' | 'hours'>('hours');
  const [customValue, setCustomValue] = useState('4');
  const [error, setError] = useState('');
  const [createdCode, setCreatedCode] = useState<InviteCodeItem | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const isCreateOrgMode = mode === 'admin' && purpose === 'CREATE_ORGANIZATION';

  useEffect(() => {
    if (!open) return;
    setCreatedCode(null);
    setError('');
    setCopiedCode(false);
    setCopiedInvite(false);
    setRole('VIEWER');
    setInitialMaxUsers('');
    setSelectedPreset(120);
    setCustomUnit('hours');
    setCustomValue('4');
    if (mode === 'admin') {
      const hasActiveOrgs = activeOrganizations.length > 0;
      const preferred =
        initialOrganizationId &&
        activeOrganizations.some(org => org.id === initialOrganizationId)
          ? initialOrganizationId
          : activeOrganizations[0]?.id || '';
      setSelectedOrgId(preferred);
      setPurpose(
        !initialOrganizationId && !hasActiveOrgs
          ? 'CREATE_ORGANIZATION'
          : 'JOIN_ORGANIZATION'
      );
    } else {
      setPurpose('JOIN_ORGANIZATION');
    }
  }, [open, mode, initialOrganizationId]);

  const computeExpiresInMinutes = (): number | null => {
    if (selectedPreset !== 'custom') {
      return selectedPreset;
    }
    const parsed = Number(customValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    const minutes =
      customUnit === 'hours' ? Math.round(parsed * 60) : Math.round(parsed);
    if (minutes < 1 || minutes > MAX_EXPIRES_IN_MINUTES) {
      return null;
    }
    return minutes;
  };

  const createMutation = useMutation({
    mutationFn: async (params: {
      expiresInMinutes: number;
      parsedInitialMaxUsers: number | null;
    }) => {
      if (mode === 'admin') {
        if (purpose === 'CREATE_ORGANIZATION') {
          return inviteCodesApi.createAdminCode({
            purpose: 'CREATE_ORGANIZATION',
            initialMaxUsers: params.parsedInitialMaxUsers,
            expiresInMinutes: params.expiresInMinutes,
          });
        }
        return inviteCodesApi.createAdminCode({
          purpose: 'JOIN_ORGANIZATION',
          organizationId: selectedOrgId,
          role,
          expiresInMinutes: params.expiresInMinutes,
        });
      }
      return inviteCodesApi.createOrgCode({
        role,
        expiresInMinutes: params.expiresInMinutes,
      });
    },
    onSuccess: invite => {
      setCreatedCode(invite);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes'] });
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes-capacity'] });
      queryClient.invalidateQueries({ queryKey: ['admin-invite-codes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });
      onCreated?.(invite);
    },
    onError: (err: any) => {
      const message = err.response?.data?.message;
      setError(
        Array.isArray(message)
          ? message[0]
          : message || 'Erro ao gerar código de acesso.'
      );
    },
  });

  const handleGenerate = () => {
    setError('');
    if (mode === 'admin' && purpose === 'JOIN_ORGANIZATION' && !selectedOrgId) {
      setError('Selecione uma organização ativa.');
      return;
    }

    let parsedInitialMaxUsers: number | null = null;
    if (isCreateOrgMode && initialMaxUsers.trim() !== '') {
      const parsed = Number(initialMaxUsers);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setError(
          'O limite inicial de usuários deve ser um número inteiro maior ou igual a 1.'
        );
        return;
      }
      parsedInitialMaxUsers = parsed;
    }

    const expiresInMinutes = computeExpiresInMinutes();
    if (!expiresInMinutes) {
      setError('Informe uma validade entre 1 minuto e 24 horas.');
      return;
    }

    createMutation.mutate({ expiresInMinutes, parsedInitialMaxUsers });
  };

  const handleCopyCode = async () => {
    if (!createdCode) return;
    const ok = await copyTextToClipboard(formatInviteCode(createdCode.code));
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleCopyInvite = async () => {
    if (!createdCode) return;
    const text = buildInviteShareText({
      code: createdCode.code,
      purpose: createdCode.purpose,
      organizationName:
        createdCode.organization?.name || organizationName || 'sua organização',
      role: createdCode.role,
      expiresAt: createdCode.expiresAt,
    });
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const handleGenerateAnother = () => {
    setCreatedCode(null);
    setError('');
    setCopiedCode(false);
    setCopiedInvite(false);
  };

  const selectedRoleOption = ROLE_OPTIONS.find(opt => opt.value === role);
  const selectedOrg = activeOrganizations.find(org => org.id === selectedOrgId);
  const selectedOrgUsage = selectedOrg
    ? (selectedOrg.activeUsersCount ?? 0) + (selectedOrg.activeCodesCount ?? 0)
    : 0;
  const selectedOrgHasLimit =
    selectedOrg?.maxUsers !== null && selectedOrg?.maxUsers !== undefined;
  const selectedOrgAtLimit =
    selectedOrgHasLimit && selectedOrgUsage >= (selectedOrg?.maxUsers ?? 0);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <VpnKeyOutlined color="primary" />
          <span>
            {createdCode
              ? 'Código de acesso gerado'
              : 'Gerar código de acesso'}
          </span>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        {createdCode ? (
          <Stack spacing={2.5} sx={{ py: 1 }}>
            <Box sx={{ textAlign: 'center' }}>
              <Stack
                direction="row"
                spacing={1}
                justifyContent="center"
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" color="text.secondary">
                  {createdCode.purpose === 'CREATE_ORGANIZATION'
                    ? 'Criar nova organização'
                    : createdCode.organization?.name}
                </Typography>
                <Chip
                  label={getRoleLabel(createdCode.role)}
                  color={getRoleChipColor(createdCode.role)}
                  size="small"
                />
                {createdCode.purpose === 'CREATE_ORGANIZATION' &&
                  createdCode.initialMaxUsers !== null && (
                    <Chip
                      label={`Limite: ${createdCode.initialMaxUsers} usuários`}
                      variant="outlined"
                      size="small"
                    />
                  )}
              </Stack>

              <Box
                sx={{
                  py: 2.5,
                  px: 3,
                  borderRadius: 2,
                  border: 1,
                  borderColor: 'primary.main',
                  bgcolor: 'action.hover',
                  display: 'inline-block',
                  minWidth: 240,
                }}
              >
                <Typography
                  variant="h3"
                  component="p"
                  sx={{
                    fontFamily:
                      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    fontWeight: 700,
                    letterSpacing: '0.2em',
                    color: 'primary.main',
                    userSelect: 'all',
                  }}
                >
                  {formatInviteCode(createdCode.code)}
                </Typography>
              </Box>

              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1.5 }}
              >
                Uso único · Válido até{' '}
                <strong>{formatExpirationLocal(createdCode.expiresAt)}</strong>{' '}
                ({formatRelativeExpiration(createdCode.expiresAt)})
              </Typography>
            </Box>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button
                fullWidth
                variant="contained"
                size="large"
                onClick={handleCopyCode}
                startIcon={copiedCode ? <Check /> : <ContentCopy />}
              >
                {copiedCode ? 'Copiado!' : 'Copiar código'}
              </Button>
              <Button
                fullWidth
                variant="outlined"
                size="large"
                onClick={handleCopyInvite}
                startIcon={copiedInvite ? <Check /> : <ShareOutlined />}
              >
                {copiedInvite ? 'Convite copiado!' : 'Copiar convite'}
              </Button>
            </Stack>

            <Alert severity="info">
              {createdCode.purpose === 'CREATE_ORGANIZATION'
                ? 'Compartilhe este código com o responsável. Ao informar o código após entrar na conta, ele criará a nova organização e ingressará automaticamente como Proprietário.'
                : 'Compartilhe este código com o usuário. Após criar a conta ou fazer login, ele poderá informar o código para ingressar imediatamente.'}
            </Alert>
          </Stack>
        ) : (
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            {error && <Alert severity="error">{error}</Alert>}

            {mode === 'admin' && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Finalidade do código
                </Typography>
                <ToggleButtonGroup
                  fullWidth
                  exclusive
                  size="small"
                  color="primary"
                  value={purpose}
                  disabled={createMutation.isPending}
                  onChange={(_e, next) => {
                    if (next) {
                      setPurpose(next);
                      setError('');
                    }
                  }}
                >
                  <ToggleButton value="JOIN_ORGANIZATION">
                    Ingressar em organização
                  </ToggleButton>
                  <ToggleButton value="CREATE_ORGANIZATION">
                    Criar nova organização
                  </ToggleButton>
                </ToggleButtonGroup>
              </Box>
            )}

            {mode === 'admin' && !isCreateOrgMode && (
              <Box>
                <FormControl fullWidth required>
                  <InputLabel>Organização</InputLabel>
                  <Select
                    label="Organização"
                    value={selectedOrgId}
                    onChange={e => setSelectedOrgId(e.target.value)}
                    disabled={createMutation.isPending}
                  >
                    {activeOrganizations.map(org => (
                      <MenuItem key={org.id} value={org.id}>
                        {org.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {selectedOrgHasLimit && (
                  <Typography
                    variant="caption"
                    color={selectedOrgAtLimit ? 'warning.main' : 'text.secondary'}
                    sx={{ display: 'block', mt: 0.75 }}
                  >
                    Capacidade atual: {selectedOrgUsage} /{' '}
                    {selectedOrg?.maxUsers} vagas em uso
                    {selectedOrgAtLimit
                      ? ' — limite atingido. Amplie o limite na tela de Organizações ou revogue um código ativo.'
                      : '.'}
                  </Typography>
                )}
              </Box>
            )}

            {mode !== 'admin' && organizationName && (
              <Typography variant="body2" color="text.secondary">
                Organização: <strong>{organizationName}</strong>
              </Typography>
            )}

            {isCreateOrgMode ? (
              <Stack spacing={2}>
                <Box
                  sx={{
                    p: 2,
                    borderRadius: 1.5,
                    border: 1,
                    borderColor: 'divider',
                    bgcolor: 'action.hover',
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    sx={{ mb: 0.5 }}
                  >
                    <Typography variant="body2" fontWeight="medium">
                      Papel ao criar a organização:
                    </Typography>
                    <Chip label="Proprietário (OWNER)" color="primary" size="small" />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    O usuário que resgatar este código definirá o nome (e
                    opcionalmente o CNPJ) da nova empresa e entrará com acesso
                    completo.
                  </Typography>
                </Box>

                <TextField
                  fullWidth
                  type="number"
                  size="small"
                  label="Limite inicial de usuários da nova organização"
                  placeholder="Ilimitado"
                  value={initialMaxUsers}
                  onChange={e => setInitialMaxUsers(e.target.value)}
                  disabled={createMutation.isPending}
                  inputProps={{ min: 1, step: 1 }}
                  helperText="Opcional. Define quantos usuários e convites ativos a nova organização poderá ter. Deixe em branco para ilimitado."
                />
              </Stack>
            ) : (
              <Box>
                <FormControl fullWidth>
                  <InputLabel>Papel do convidado</InputLabel>
                  <Select
                    label="Papel do convidado"
                    value={role}
                    onChange={e => setRole(e.target.value as InviteCodeRole)}
                    disabled={createMutation.isPending}
                  >
                    {ROLE_OPTIONS.map(option => (
                      <MenuItem key={option.value} value={option.value}>
                        <Box>
                          <Typography variant="body2" fontWeight="medium">
                            {option.label}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {option.description}
                          </Typography>
                        </Box>
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {selectedRoleOption && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 0.75 }}
                  >
                    {selectedRoleOption.description}
                  </Typography>
                )}
              </Box>
            )}

            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Validade do código (máximo 24 horas)
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {EXPIRATION_PRESETS.map(preset => (
                  <Chip
                    key={preset.minutes}
                    label={preset.label}
                    clickable
                    color={
                      selectedPreset === preset.minutes ? 'primary' : 'default'
                    }
                    variant={
                      selectedPreset === preset.minutes ? 'filled' : 'outlined'
                    }
                    onClick={() => setSelectedPreset(preset.minutes)}
                  />
                ))}
                <Chip
                  label="Personalizado"
                  clickable
                  color={selectedPreset === 'custom' ? 'primary' : 'default'}
                  variant={selectedPreset === 'custom' ? 'filled' : 'outlined'}
                  onClick={() => setSelectedPreset('custom')}
                />
              </Stack>

              {selectedPreset === 'custom' && (
                <Stack
                  direction="row"
                  spacing={1.5}
                  alignItems="center"
                  sx={{ mt: 2 }}
                >
                  <TextField
                    type="number"
                    size="small"
                    label="Duração"
                    value={customValue}
                    onChange={e => setCustomValue(e.target.value)}
                    inputProps={{
                      min: 1,
                      max: customUnit === 'hours' ? 24 : 1440,
                    }}
                    sx={{ width: 140 }}
                  />
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={customUnit}
                    onChange={(_e, next) => {
                      if (next) setCustomUnit(next);
                    }}
                  >
                    <ToggleButton value="minutes">Minutos</ToggleButton>
                    <ToggleButton value="hours">Horas</ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              )}
            </Box>
          </Stack>
        )}
      </DialogContent>

      <DialogActions>
        {createdCode ? (
          <>
            <Button onClick={handleGenerateAnother}>Gerar outro</Button>
            <Button variant="contained" onClick={onClose}>
              Concluir
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose} disabled={createMutation.isPending}>
              Cancelar
            </Button>
            <Button
              variant="contained"
              onClick={handleGenerate}
              disabled={createMutation.isPending}
              startIcon={
                createMutation.isPending ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <VpnKeyOutlined />
                )
              }
            >
              {createMutation.isPending ? 'Gerando...' : 'Gerar código'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
