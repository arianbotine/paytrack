import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import { AuthProvider } from '../../../infrastructure/database/prisma-client';
import { VerifiedExternalIdentity } from './verified-external-identity.interface';

const VALID_GOOGLE_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com',
]);

@Injectable()
export class GoogleIdentityAdapter {
  private readonly oauthClient: OAuth2Client;

  constructor(private readonly configService: ConfigService) {
    this.oauthClient = new OAuth2Client();
  }

  /**
   * Valida criptograficamente um ID Token emitido pelo Google Identity Services (GIS)
   * e retorna a identidade externa normalizada.
   *
   * @throws {UnauthorizedException} Quando o token é inválido, expirado, de audiência divergente ou possui e-mail não verificado.
   */
  async verifyIdToken(idToken: string): Promise<VerifiedExternalIdentity> {
    const clientId = this.configService.get<string>('GOOGLE_CLIENT_ID')?.trim();
    if (!clientId) {
      throw new UnauthorizedException(
        'Autenticação com Google não está configurada'
      );
    }

    let ticket: LoginTicket;
    try {
      ticket = await this.oauthClient.verifyIdToken({
        idToken,
        audience: clientId,
      });
    } catch {
      throw new UnauthorizedException('Token do Google inválido ou expirado');
    }

    const payload = ticket.getPayload();
    if (
      !payload ||
      !payload.sub ||
      !payload.email ||
      !payload.iss ||
      !VALID_GOOGLE_ISSUERS.has(payload.iss)
    ) {
      throw new UnauthorizedException('Token do Google inválido ou expirado');
    }

    if (payload.email_verified !== true) {
      throw new UnauthorizedException(
        'O e-mail da conta Google não está verificado'
      );
    }

    return {
      provider: AuthProvider.GOOGLE,
      providerAccountId: payload.sub,
      email: payload.email.trim().toLowerCase(),
      emailVerified: true,
      name: payload.name?.trim() || null,
    };
  }
}
