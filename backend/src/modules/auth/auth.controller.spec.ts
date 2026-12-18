import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { FederatedAuthService } from './federated-auth.service';
import { GoogleIdentityAdapter } from './providers/google-identity.adapter';

describe('AuthController (Origin validation, cookie scope and logout)', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalCorsOrigins = process.env.CORS_ORIGINS;

  let authService: {
    refreshTokens: ReturnType<typeof vi.fn>;
    revokeRefreshToken: ReturnType<typeof vi.fn>;
  };
  let controller: AuthController;
  let res: {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    process.env.CORS_ORIGINS =
      'https://paytrack-five.vercel.app, https://paytrack-six.vercel.app';

    authService = {
      refreshTokens: vi.fn().mockResolvedValue({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        user: { id: 'user-1', email: 'u@test.com', name: 'Test' },
      }),
      revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
    };

    res = {
      cookie: vi.fn(),
      clearCookie: vi.fn(),
    };

    controller = new AuthController(
      authService as unknown as AuthService,
      {} as unknown as FederatedAuthService,
      {} as unknown as GoogleIdentityAdapter
    );
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.CORS_ORIGINS = originalCorsOrigins;
  });

  it('rejects refresh with 403 when Origin is not in CORS_ORIGINS in production', async () => {
    const req = {
      headers: { origin: 'https://evil.example.com' },
      cookies: { refreshToken: 'valid-refresh' },
    } as unknown as Request;

    await expect(
      controller.refresh(req, res as unknown as Response)
    ).rejects.toThrow(ForbiddenException);
    expect(authService.refreshTokens).not.toHaveBeenCalled();
  });

  it('allows refresh and sets refreshToken cookie with Path=/api/auth when Origin is allowed', async () => {
    const req = {
      headers: { origin: 'https://paytrack-five.vercel.app' },
      cookies: { refreshToken: 'valid-refresh' },
    } as unknown as Request;

    const result = await controller.refresh(req, res as unknown as Response);

    expect(result.accessToken).toBe('new-access');
    expect(res.cookie).toHaveBeenCalledWith(
      'refreshToken',
      'new-refresh',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        path: '/api/auth',
      })
    );
  });

  it('allows server-to-server refresh calls without Origin header (bff-mobile compatibility)', async () => {
    const req = {
      headers: {},
      cookies: { refreshToken: 'bff-refresh' },
    } as unknown as Request;

    const result = await controller.refresh(req, res as unknown as Response);

    expect(result.accessToken).toBe('new-access');
    expect(authService.refreshTokens).toHaveBeenCalledWith('bff-refresh');
    expect(res.cookie).toHaveBeenCalledWith(
      'refreshToken',
      'new-refresh',
      expect.objectContaining({ path: '/api/auth' })
    );
  });

  it('clears refreshToken cookie when refreshTokens rejects with 401', async () => {
    authService.refreshTokens.mockRejectedValue(
      new UnauthorizedException('Sessão comprometida')
    );
    const req = {
      headers: { origin: 'https://paytrack-five.vercel.app' },
      cookies: { refreshToken: 'reused-refresh' },
    } as unknown as Request;

    await expect(
      controller.refresh(req, res as unknown as Response)
    ).rejects.toThrow(UnauthorizedException);
    expect(res.clearCookie).toHaveBeenCalledWith(
      'refreshToken',
      expect.objectContaining({ path: '/api/auth' })
    );
  });

  it('revokes refresh session and clears cookie on logout', async () => {
    const req = {
      cookies: { refreshToken: 'active-refresh' },
    } as unknown as Request;

    const result = await controller.logout(req, res as unknown as Response);

    expect(authService.revokeRefreshToken).toHaveBeenCalledWith(
      'active-refresh'
    );
    expect(res.clearCookie).toHaveBeenCalledWith(
      'refreshToken',
      expect.objectContaining({ path: '/api/auth' })
    );
    expect(result).toEqual({ message: 'Logout realizado com sucesso' });
  });
});
