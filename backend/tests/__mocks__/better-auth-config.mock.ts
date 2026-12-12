/// <reference types="vitest/globals" />

/**
 * Mock do módulo better-auth.config para testes E2E.
 * Isola a autenticação social de credenciais reais de provedores OAuth externos.
 * Este mock expõe a interface mínima usada por SocialAuthService.
 */
interface SocialAuthMock {
  api: {
    getSession: ReturnType<typeof vi.fn>;
    signOut: ReturnType<typeof vi.fn>;
  };
  handler: ReturnType<typeof vi.fn>;
}

export const socialAuth: SocialAuthMock = {
  api: {
    getSession: vi.fn().mockResolvedValue(null),
    signOut: vi.fn().mockResolvedValue(undefined),
  },
  handler: vi.fn().mockResolvedValue(undefined),
};
