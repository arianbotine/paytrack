import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Container,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import { api } from '@/lib/api';
import { useUIStore } from '@/lib/stores/uiStore';
import { ConfirmDialog } from '@/shared/components/ConfirmDialog';
import { inviteCodesApi } from '@/features/invite-codes/inviteCodesApi';
import {
  formatInviteCode,
  type InviteCodeItem,
  type InviteCodePurpose,
} from '@/features/invite-codes/inviteCodeUtils';
import {
  GenerateInviteCodeDialog,
  type SelectableOrganization,
} from '@/features/invite-codes/components/GenerateInviteCodeDialog';
import { InviteCodesTable } from '@/features/invite-codes/components/InviteCodesTable';

export function AdminInviteCodesPage() {
  const queryClient = useQueryClient();
  const showNotification = useUIStore(state => state.showNotification);

  const [organizationFilter, setOrganizationFilter] = useState('');
  const [purposeFilter, setPurposeFilter] = useState<'' | InviteCodePurpose>(
    ''
  );
  const [generateOpen, setGenerateOpen] = useState(false);
  const [codeToRevoke, setCodeToRevoke] = useState<InviteCodeItem | null>(null);

  const { data: organizations = [] } = useQuery({
    queryKey: ['admin-organizations'],
    queryFn: async () => {
      const response = await api.get('/admin/organizations');
      return response.data as SelectableOrganization[];
    },
  });

  const { data: inviteCodes = [], isLoading } = useQuery({
    queryKey: ['admin-invite-codes', organizationFilter, purposeFilter],
    queryFn: () =>
      inviteCodesApi.listAdminCodes({
        organizationId: organizationFilter || undefined,
        purpose: purposeFilter || undefined,
      }),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => inviteCodesApi.revokeAdminCode(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-invite-codes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });
      showNotification('Código de acesso revogado com sucesso!', 'success');
      setCodeToRevoke(null);
    },
    onError: (err: any) => {
      showNotification(
        err.response?.data?.message || 'Erro ao revogar código de acesso',
        'error'
      );
    },
  });

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight="bold">
            Códigos de Acesso
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Gere, acompanhe e revogue códigos de uso único para ingressar em
            organizações existentes ou criar novas organizações.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<VpnKeyOutlined />}
          onClick={() => setGenerateOpen(true)}
        >
          Gerar código
        </Button>
      </Box>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ mb: 2.5 }}
      >
        <FormControl size="small" sx={{ minWidth: 240 }}>
          <InputLabel>Finalidade</InputLabel>
          <Select
            label="Finalidade"
            value={purposeFilter}
            onChange={e =>
              setPurposeFilter(e.target.value as '' | InviteCodePurpose)
            }
          >
            <MenuItem value="">Todas as finalidades</MenuItem>
            <MenuItem value="JOIN_ORGANIZATION">
              Ingressar em organização
            </MenuItem>
            <MenuItem value="CREATE_ORGANIZATION">
              Criar nova organização
            </MenuItem>
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 260 }}>
          <InputLabel>Filtrar por organização</InputLabel>
          <Select
            label="Filtrar por organização"
            value={organizationFilter}
            onChange={e => setOrganizationFilter(e.target.value)}
          >
            <MenuItem value="">Todas as organizações</MenuItem>
            {organizations.map(org => (
              <MenuItem key={org.id} value={org.id}>
                {org.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>

      <InviteCodesTable
        codes={inviteCodes}
        isLoading={isLoading}
        showOrganization
        onRequestRevoke={item => setCodeToRevoke(item)}
      />

      <GenerateInviteCodeDialog
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        mode="admin"
        organizations={organizations}
        initialOrganizationId={organizationFilter || undefined}
      />

      <ConfirmDialog
        open={Boolean(codeToRevoke)}
        title="Revogar Código de Acesso"
        message={
          codeToRevoke?.purpose === 'CREATE_ORGANIZATION'
            ? `Tem certeza que deseja revogar o código de criação "${formatInviteCode(codeToRevoke.code)}"?`
            : `Tem certeza que deseja revogar o código "${codeToRevoke ? formatInviteCode(codeToRevoke.code) : ''}" da organização "${codeToRevoke?.organization?.name || ''}"?`
        }
        confirmLabel="Revogar"
        onConfirm={() => {
          if (codeToRevoke) {
            revokeMutation.mutate(codeToRevoke.id);
          }
        }}
        onCancel={() => setCodeToRevoke(null)}
        isLoading={revokeMutation.isPending}
      />
    </Container>
  );
}
