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
    queryKey: ['admin-invite-codes', organizationFilter],
    queryFn: () =>
      inviteCodesApi.listAdminCodes(organizationFilter || undefined),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => inviteCodesApi.revokeAdminCode(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-invite-codes'] });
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

  const hasActiveOrganizations = organizations.some(org => org.isActive);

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
            Gere, acompanhe e revogue códigos de ingresso de uso único para
            qualquer organização ativa.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<VpnKeyOutlined />}
          onClick={() => setGenerateOpen(true)}
          disabled={!hasActiveOrganizations}
        >
          Gerar código
        </Button>
      </Box>

      <Box sx={{ mb: 2.5, maxWidth: 320 }}>
        <FormControl fullWidth size="small">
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
      </Box>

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
        message={`Tem certeza que deseja revogar o código "${codeToRevoke ? formatInviteCode(codeToRevoke.code) : ''}" da organização "${codeToRevoke?.organization.name || ''}"?`}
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
