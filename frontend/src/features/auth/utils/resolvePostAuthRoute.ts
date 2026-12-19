const AUTH_PATHS = new Set(['/login', '/register', '/select-organization']);

export interface PostAuthUser {
  isSystemAdmin?: boolean;
  currentOrganization?: { id: string; name: string; role: string } | null;
  availableOrganizations?: Array<{ id: string; name: string; role: string }>;
}

/**
 * Valida se um destino de retorno pós-autenticação é uma rota interna segura
 * fora das páginas de autenticação e seleção.
 */
export function sanitizeReturnPath(
  candidate: unknown,
  fallback = '/dashboard'
): string {
  if (typeof candidate !== 'string') {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }

  const pathname = trimmed.split(/[?#]/)[0];
  if (pathname === '/' || AUTH_PATHS.has(pathname)) {
    return fallback;
  }

  return trimmed;
}

/**
 * Resolve o destino inicial após autenticação ou restauração de sessão
 * conforme a disponibilidade de organização ativa e o papel do usuário.
 */
export function resolvePostAuthRoute(
  user: PostAuthUser,
  fallbackPath = '/dashboard'
): string {
  if (user.currentOrganization) {
    return sanitizeReturnPath(fallbackPath, '/dashboard');
  }

  if ((user.availableOrganizations?.length ?? 0) > 0) {
    return '/select-organization';
  }

  if (user.isSystemAdmin) {
    return '/admin';
  }

  return '/select-organization';
}
