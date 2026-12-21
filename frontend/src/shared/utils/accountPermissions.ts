export interface AccountPermissions {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canRegisterPayment: boolean;
  canManageInstallments: boolean;
}

const WRITE_ROLES = new Set(['OWNER', 'ADMIN', 'ACCOUNTANT']);
const DELETE_ROLES = new Set(['OWNER', 'ADMIN']);

/**
 * Deriva as permissões de interface para Contas a Pagar e Contas a Receber
 * a partir do papel do usuário na organização ativa, espelhando os decorators
 * `@Roles` dos controllers de backend.
 */
export function getAccountPermissions(
  role?: string | null
): AccountPermissions {
  const canWrite = Boolean(role && WRITE_ROLES.has(role));
  const canDelete = Boolean(role && DELETE_ROLES.has(role));

  return {
    canCreate: canWrite,
    canEdit: canWrite,
    canDelete,
    canRegisterPayment: canWrite,
    canManageInstallments: canWrite,
  };
}
