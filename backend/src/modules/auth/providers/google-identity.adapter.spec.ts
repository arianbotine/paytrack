import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import { AuthProvider } from '../../../infrastructure/database/prisma-client';
import { GoogleIdentityAdapter } from './google-identity.adapter';

describe('GoogleIdentityAdapter', () => {
  const configuredClientId = 'google-client-id.apps.googleusercontent.com';
  let configService: { get: ReturnType<typeof vi.fn> };
  let adapter: GoogleIdentityAdapter;

  beforeEach(() => {
    vi.restoreAllMocks();
    configService = {
      get: vi.fn((key: string) =>
        key === 'GOOGLE_CLIENT_ID' ? configuredClientId : undefined
      ),
    };
    adapter = new GoogleIdentityAdapter(
      configService as unknown as ConfigService
    );
  });

  it('returns VerifiedExternalIdentity for a valid Google ID token', async () => {
    const verifySpy = vi
      .spyOn(OAuth2Client.prototype, 'verifyIdToken')
      .mockResolvedValue({
        getPayload: () => ({
          sub: 'google-sub-123',
          email: '  Maria.Silva@Example.COM ',
          email_verified: true,
          name: ' Maria Silva ',
          iss: 'https://accounts.google.com',
          aud: configuredClientId,
          exp: Math.floor(Date.now() / 1000) + 3600,
          iat: Math.floor(Date.now() / 1000),
        }),
      } as unknown as LoginTicket);

    const identity = await adapter.verifyIdToken('valid-id-token');

    expect(verifySpy).toHaveBeenCalledWith({
      idToken: 'valid-id-token',
      audience: configuredClientId,
    });
    expect(identity).toEqual({
      provider: AuthProvider.GOOGLE,
      providerAccountId: 'google-sub-123',
      email: 'maria.silva@example.com',
      emailVerified: true,
      name: 'Maria Silva',
    });
  });

  it('rejects an invalid or tampered ID token with UnauthorizedException', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(
      new Error('Wrong number of segments in token')
    );

    await expect(adapter.verifyIdToken('malformed-token')).rejects.toThrow(
      new UnauthorizedException('Token do Google inválido ou expirado')
    );
  });

  it('rejects an expired ID token with UnauthorizedException', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(
      new Error('Token used too late')
    );

    await expect(adapter.verifyIdToken('expired-token')).rejects.toThrow(
      new UnauthorizedException('Token do Google inválido ou expirado')
    );
  });

  it('rejects an ID token with mismatched audience with UnauthorizedException', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(
      new Error('Wrong recipient, payload audience != requiredAudience')
    );

    await expect(adapter.verifyIdToken('wrong-aud-token')).rejects.toThrow(
      new UnauthorizedException('Token do Google inválido ou expirado')
    );
  });

  it('rejects an ID token when email_verified is false', async () => {
    vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
      getPayload: () => ({
        sub: 'google-sub-456',
        email: 'unverified@example.com',
        email_verified: false,
        name: 'Unverified User',
        iss: 'accounts.google.com',
        aud: configuredClientId,
        exp: Math.floor(Date.now() / 1000) + 3600,
        iat: Math.floor(Date.now() / 1000),
      }),
    } as unknown as LoginTicket);

    await expect(adapter.verifyIdToken('unverified-token')).rejects.toThrow(
      new UnauthorizedException('O e-mail da conta Google não está verificado')
    );
  });

  it('rejects when GOOGLE_CLIENT_ID is not configured', async () => {
    configService.get.mockReturnValue(undefined);

    await expect(adapter.verifyIdToken('any-token')).rejects.toThrow(
      new UnauthorizedException('Autenticação com Google não está configurada')
    );
  });
});
