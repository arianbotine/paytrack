import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  TransactionManager,
  UserIdentitiesRepository,
  UsersRepository,
  UserWithActiveOrganizations,
} from '../../infrastructure/database';
import { AuthService } from './auth.service';
import { AuthResponseDto } from './dto/auth.dto';
import { VerifiedExternalIdentity } from './providers/verified-external-identity.interface';

@Injectable()
export class FederatedAuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly userIdentitiesRepository: UserIdentitiesRepository,
    private readonly transactionManager: TransactionManager,
    private readonly authService: AuthService
  ) {}

  /**
   * Autentica uma identidade externa já verificada pelo adaptador do provedor.
   * Realiza busca primária por `(provider, providerAccountId)`, unificação automática por
   * e-mail verificado preservando `users.password` e provisionamento atômico para contas inéditas.
   *
   * @throws {UnauthorizedException} Quando o e-mail não está verificado ou o usuário está inativo.
   */
  async authenticate(
    identity: VerifiedExternalIdentity
  ): Promise<AuthResponseDto> {
    if (!identity.emailVerified) {
      throw new UnauthorizedException(
        'O e-mail da conta externa não está verificado'
      );
    }

    const normalizedEmail = identity.email.trim().toLowerCase();

    const existingIdentity =
      await this.userIdentitiesRepository.findByProviderAccount(
        identity.provider,
        identity.providerAccountId
      );

    if (existingIdentity) {
      if (!existingIdentity.user.isActive) {
        throw new UnauthorizedException('Usuário não encontrado ou inativo');
      }

      if (existingIdentity.providerEmail !== normalizedEmail) {
        await this.userIdentitiesRepository.updateProviderEmail(
          existingIdentity.id,
          normalizedEmail
        );
      }

      return this.authService.createSessionForUser(existingIdentity.user);
    }

    const user = await this.linkOrProvisionUser(identity, normalizedEmail);
    return this.authService.createSessionForUser(user);
  }

  private async linkOrProvisionUser(
    identity: VerifiedExternalIdentity,
    normalizedEmail: string
  ): Promise<UserWithActiveOrganizations> {
    try {
      return await this.transactionManager.run(async tx => {
        const existingUser =
          await this.usersRepository.findByEmailWithActiveOrganizations(
            normalizedEmail,
            tx
          );

        if (existingUser) {
          if (!existingUser.isActive) {
            throw new UnauthorizedException(
              'Usuário não encontrado ou inativo'
            );
          }

          await this.userIdentitiesRepository.create(
            {
              userId: existingUser.id,
              provider: identity.provider,
              providerAccountId: identity.providerAccountId,
              providerEmail: normalizedEmail,
            },
            tx
          );

          return existingUser;
        }

        const resolvedName = this.resolveUserName(
          identity.name,
          normalizedEmail
        );
        const createdUser = await this.usersRepository.create(
          {
            email: normalizedEmail,
            name: resolvedName,
            password: null,
            isActive: true,
            isSystemAdmin: false,
          },
          tx
        );

        await this.userIdentitiesRepository.create(
          {
            userId: createdUser.id,
            provider: identity.provider,
            providerAccountId: identity.providerAccountId,
            providerEmail: normalizedEmail,
          },
          tx
        );

        return {
          ...createdUser,
          password: null,
          lastOrganizationId: null,
          organizations: [],
        };
      });
    } catch (error) {
      if (error instanceof ConflictException) {
        const concurrentIdentity =
          await this.userIdentitiesRepository.findByProviderAccount(
            identity.provider,
            identity.providerAccountId
          );

        if (concurrentIdentity) {
          if (!concurrentIdentity.user.isActive) {
            throw new UnauthorizedException(
              'Usuário não encontrado ou inativo'
            );
          }
          return concurrentIdentity.user;
        }
      }

      throw error;
    }
  }

  private resolveUserName(
    name: string | null | undefined,
    normalizedEmail: string
  ): string {
    const trimmedName = name?.trim();
    const fallbackName = normalizedEmail.split('@')[0] || 'Usuário';
    return (
      trimmedName && trimmedName.length > 0 ? trimmedName : fallbackName
    ).slice(0, 100);
  }
}
