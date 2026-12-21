import { useMemo } from 'react';
import { useAuthStore } from '../../lib/stores/authStore';
import {
  getAccountPermissions,
  type AccountPermissions,
} from '../utils/accountPermissions';

/**
 * Retorna as permissões RBAC do usuário autenticado na organização ativa
 * para operações de Contas a Pagar e Contas a Receber.
 */
export function useAccountPermissions(): AccountPermissions {
  const role = useAuthStore(state => state.user?.currentOrganization?.role);

  return useMemo(() => getAccountPermissions(role), [role]);
}
