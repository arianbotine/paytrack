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
  type InviteCodeRole,
} from '../inviteCodeUtils';

export interface SelectableOrganization {
  id: string;
  name: string;
  isActive: boolean;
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

  const [selectedOrgId, setSelectedOrgId] = useState(
    initialOrganizationId || ''
  );
  const [role, setRole] = useState<InviteCodeRole>('VIEWER');
  const [selectedPreset, setSelectedPreset] = useState<number | 'custom'>(120);
  const [customUnit, setCustomUnit] = useState<'minutes' | 'hours'>('hours');
  const [customValue, setCustomValue] = useState('4');
  const [error, setError] = useState('');
  const [createdCode, setCreatedCode] = useState<InviteCodeItem | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCreatedCode(null);
    setError('');
    setCopiedCode(false);
    setCopiedInvite(false);
    setRole('VIEWER');
    setSelectedPreset(120);
    setCustomUnit('hours');
    setCustomValue('4');
    if (mode === 'admin') {
      const preferred =
        initialOrganizationId &&
        activeOrganizations.some(org => org.id === initialOrganizationId)
          ? initialOrganizationId
          : activeOrganizations[0]?.id || '';
      setSelectedOrgId(preferred);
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
    mutationFn: async (expiresInMinutes: number) => {
      if (mode === 'admin') {
        return inviteCodesApi.createAdminCode({
          organizationId: selectedOrgId,
          role,
          expiresInMinutes,
        });
      }
      return inviteCodesApi.createOrgCode({
        role,
        expiresInMinutes,
      });
    },
    onSuccess: invite => {
      setCreatedCode(invite);
      setError('');
      queryClient.invalidateQueries({ queryKey: ['org-invite-codes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-invite-codes'] });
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
    if (mode === 'admin' && !selectedOrgId) {
      setError('Selecione uma organização ativa.');
      return;
    }

    const expiresInMinutes = computeExpiresInMinutes();
    if (!expiresInMinutes) {
      setError('Informe uma validade entre 1 minuto e 24 horas.');
      return;
    }

    createMutation.mutate(expiresInMinutes);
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
      organizationName:
        createdCode.organization.name || organizationName || 'sua organização',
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
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" color="text.secondary">
                  {createdCode.organization.name}
                </Typography>
                <Chip
                  label={getRoleLabel(createdCode.role)}
                  color={getRoleChipColor(createdCode.role)}
                  size="small"
                />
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
              Compartilhe este código com o usuário. Após criar a conta ou fazer
              login, ele poderá informar o código para ingressar imediatamente.
            </Alert>
          </Stack>
        ) : (
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            {error && <Alert severity="error">{error}</Alert>}

            {mode === 'admin' ? (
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
            ) : (
              organizationName && (
                <Typography variant="body2" color="text.secondary">
                  Organização: <strong>{organizationName}</strong>
                </Typography>
              )
            )}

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
