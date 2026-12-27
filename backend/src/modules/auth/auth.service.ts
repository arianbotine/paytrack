import { createHash, randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import {
  OrganizationInviteCodesRepository,
  OrganizationsRepository,
  RefreshSessionsRepository,
  TransactionManager,
  UserOrganizationsRepository,
  UsersRepository,
  UserWithActiveOrganizations,
} from '../../infrastructure/database';
import {
  AuthResponseDto,
  InspectInviteCodeDto,
  InspectInviteCodeResponseDto,
  JwtPayload,
  LoginDto,
  RedeemInviteCodeDto,
  RegisterDto,
  SelectOrganizationDto,
} from './dto/auth.dto';
import {
  InviteCodePurpose,
  UserRole,
} from '../../infrastructure/database/prisma-client';
import {
  INVITE_CODE_LENGTH,
  normalizeInviteCode,
} from '../users/invite-codes.service';

const INVALID_INVITE_CODE_MESSAGE =
  'Código de acesso inválido, expirado ou já utilizado';

const DEFAULT_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function parseDurationMs(value: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/i.exec(value.trim());
  if (!match) {
    const numericSeconds = Number(value);
    return Number.isFinite(numericSeconds) && numericSeconds > 0
      ? numericSeconds * 1000
      : fallbackMs;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * multipliers[unit];
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly organizationsRepository: OrganizationsRepository,
    private readonly organizationInviteCodesRepository: OrganizationInviteCodesRepository,
    private readonly userOrganizationsRepository: UserOrganizationsRepository,
    private readonly refreshSessionsRepository: RefreshSessionsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {}

  async login(loginDto: LoginDto): Promise<AuthResponseDto> {
    const { email, password } = loginDto;

    const user =
      await this.usersRepository.findByEmailWithActiveOrganizations(email);

    if (!user || !user.isActive || !user.password) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    return this.buildAuthSessionResponse(user);
  }

  /**
   * Registra uma nova conta ativa sem organizações vinculadas e retorna sessão autenticada.
   *
   * @throws {ConflictException} Quando já existe conta com o e-mail normalizado.
   */
  async register(registerDto: RegisterDto): Promise<AuthResponseDto> {
    const email = registerDto.email.trim().toLowerCase();
    const name = registerDto.name.trim();

    const existingUser = await this.usersRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictException('Este e-mail já está em uso');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);
    const createdUser = await this.usersRepository.create({
      email,
      name,
      password: hashedPassword,
      isActive: true,
      isSystemAdmin: false,
    });

    return this.buildAuthSessionResponse({
      ...createdUser,
      password: hashedPassword,
      lastOrganizationId: null,
      organizations: [],
    });
  }

  /**
   * Valida um código de acesso sem consumi-lo, retornando finalidade, papel e nome da organização alvo.
   *
   * @throws {BadRequestException} Quando o código é inválido, expirado, revogado, já usado ou a organização está inativa.
   */
  async inspectInviteCode(
    dto: InspectInviteCodeDto
  ): Promise<InspectInviteCodeResponseDto> {
    const normalizedCode = normalizeInviteCode(dto.code);
    if (normalizedCode.length !== INVITE_CODE_LENGTH) {
      throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
    }

    const now = new Date();
    const invite =
      await this.organizationInviteCodesRepository.findByCode(normalizedCode);

    if (
      !invite ||
      invite.usedAt !== null ||
      invite.revokedAt !== null ||
      invite.expiresAt <= now
    ) {
      throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
    }

    if (invite.purpose === InviteCodePurpose.CREATE_ORGANIZATION) {
      return {
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
        organizationName: null,
      };
    }

    if (!invite.organizationId || !invite.organization?.isActive) {
      throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
    }

    return {
      purpose: InviteCodePurpose.JOIN_ORGANIZATION,
      role: invite.role,
      organizationName: invite.organization.name,
    };
  }

  /**
   * Resgata atomicamente um código de acesso de uso único (`JOIN_ORGANIZATION` ou `CREATE_ORGANIZATION`),
   * vincula o usuário autenticado (criando a organização como `OWNER` quando aplicável)
   * e retorna nova sessão já escopada na organização.
   *
   * @throws {BadRequestException} Quando o código é inválido, expirado, revogado, já usado, a organização está inativa ou falta `organizationName` na criação.
   * @throws {ConflictException} Quando o usuário já pertence à organização ou o CNPJ informado já está cadastrado (sem consumir o código).
   */
  async redeemInviteCode(
    userId: string,
    dto: RedeemInviteCodeDto
  ): Promise<AuthResponseDto> {
    const normalizedCode = normalizeInviteCode(dto.code);
    if (normalizedCode.length !== INVITE_CODE_LENGTH) {
      throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
    }

    const redeemedOrganizationId = await this.transactionManager.run(
      async tx => {
        const now = new Date();
        const invite =
          await this.organizationInviteCodesRepository.findByCode(
            normalizedCode,
            tx
          );

        if (
          !invite ||
          invite.usedAt !== null ||
          invite.revokedAt !== null ||
          invite.expiresAt <= now
        ) {
          throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
        }

        if (invite.purpose === InviteCodePurpose.CREATE_ORGANIZATION) {
          const organizationName = dto.organizationName?.trim();
          if (!organizationName) {
            throw new BadRequestException(
              'O nome da organização é obrigatório para utilizar este código'
            );
          }

          const normalizedDocument = dto.document?.trim() || null;
          if (normalizedDocument) {
            const existingOrganization =
              await this.organizationsRepository.findByDocument(
                normalizedDocument,
                undefined,
                tx
              );
            if (existingOrganization) {
              throw new ConflictException('CNPJ já cadastrado');
            }
          }

          const createdOrganization = await this.organizationsRepository.create(
            {
              name: organizationName,
              document: normalizedDocument,
              maxUsers: invite.initialMaxUsers ?? null,
            },
            tx
          );

          const consumed =
            await this.organizationInviteCodesRepository.consumeAtomically(
              invite.id,
              userId,
              now,
              tx,
              createdOrganization.id
            );

          if (!consumed) {
            throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
          }

          await this.userOrganizationsRepository.create(
            {
              userId,
              organizationId: createdOrganization.id,
              role: UserRole.OWNER,
            },
            tx
          );

          return createdOrganization.id;
        }

        if (!invite.organizationId || !invite.organization?.isActive) {
          throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
        }

        const existingMembership =
          await this.userOrganizationsRepository.findByUserAndOrganization(
            userId,
            invite.organizationId,
            tx
          );

        if (existingMembership) {
          throw new ConflictException('Você já faz parte desta organização');
        }

        const consumed =
          await this.organizationInviteCodesRepository.consumeAtomically(
            invite.id,
            userId,
            now,
            tx
          );

        if (!consumed) {
          throw new BadRequestException(INVALID_INVITE_CODE_MESSAGE);
        }

        await this.userOrganizationsRepository.create(
          {
            userId,
            organizationId: invite.organizationId,
            role: invite.role,
          },
          tx
        );

        return invite.organizationId;
      }
    );

    return this.selectOrganization(userId, {
      organizationId: redeemedOrganizationId,
    });
  }

  async selectOrganization(
    userId: string,
    dto: SelectOrganizationDto
  ): Promise<AuthResponseDto> {
    const { organizationId } = dto;

    const user =
      await this.usersRepository.findByIdWithActiveOrganizations(userId);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuário não encontrado');
    }

    if (user.isSystemAdmin) {
      const organization =
        await this.organizationsRepository.findSummaryById(organizationId);

      if (!organization) {
        throw new UnauthorizedException('Organização não encontrada');
      }

      if (!organization.isActive) {
        throw new UnauthorizedException('Organização inativa');
      }

      const availableOrganizations = await this.getAvailableOrganizations(user);
      const currentOrganization = {
        id: organization.id,
        name: organization.name,
        role: 'OWNER',
      };

      const tokens = await this.generateTokens(
        user,
        organizationId,
        'OWNER',
        user.isSystemAdmin
      );

      await this.persistRefreshSession(user.id, tokens.refreshToken);
      await this.usersRepository.updateLastOrganization(
        user.id,
        organizationId
      );

      return {
        ...tokens,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          isSystemAdmin: user.isSystemAdmin,
          currentOrganization,
          availableOrganizations,
        },
      };
    }

    const selectedOrgAssoc = user.organizations.find(
      uo => uo.organization.id === organizationId && uo.organization.isActive
    );

    if (!selectedOrgAssoc) {
      throw new UnauthorizedException(
        'Organização não disponível para o usuário'
      );
    }

    const availableOrganizations = await this.getAvailableOrganizations(user);

    const currentOrganization = {
      id: selectedOrgAssoc.organization.id,
      name: selectedOrgAssoc.organization.name,
      role: selectedOrgAssoc.role,
    };

    const tokens = await this.generateTokens(
      user,
      organizationId,
      selectedOrgAssoc.role,
      user.isSystemAdmin
    );

    await this.persistRefreshSession(user.id, tokens.refreshToken);
    await this.usersRepository.updateLastOrganization(user.id, organizationId);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        isSystemAdmin: user.isSystemAdmin,
        currentOrganization,
        availableOrganizations,
      },
    };
  }

  async refreshTokens(refreshToken: string): Promise<AuthResponseDto> {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado');
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const session =
      await this.refreshSessionsRepository.findByTokenHash(tokenHash);

    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }

    if (session.revokedAt !== null || session.replacedBySessionId !== null) {
      await this.refreshSessionsRepository.revokeFamily(session.familyId);
      throw new UnauthorizedException(
        'Sessão comprometida. Faça login novamente.'
      );
    }

    if (session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Sessão expirada');
    }

    const user = await this.usersRepository.findByIdWithActiveOrganizations(
      payload.sub
    );

    if (!user || !user.isActive) {
      await this.refreshSessionsRepository.revokeFamily(session.familyId);
      throw new UnauthorizedException('Token inválido');
    }

    const availableOrganizations = await this.getAvailableOrganizations(user);
    const currentOrganization = this.resolveSessionOrganization(
      user,
      availableOrganizations,
      payload.organizationId
    );
    const organizationId = currentOrganization?.id;
    const role = currentOrganization?.role;

    const tokens = await this.generateTokens(
      user,
      organizationId,
      role,
      user.isSystemAdmin
    );

    const nextSessionId = randomUUID();
    const rotated = await this.transactionManager.run(async tx => {
      const marked = await this.refreshSessionsRepository.markRotatedAtomically(
        session.id,
        nextSessionId,
        new Date(),
        tx
      );

      if (!marked) {
        return false;
      }

      await this.refreshSessionsRepository.create(
        {
          id: nextSessionId,
          userId: user.id,
          familyId: session.familyId,
          tokenHash: hashRefreshToken(tokens.refreshToken),
          expiresAt: this.getRefreshExpiresAt(),
        },
        tx
      );

      return true;
    });

    if (!rotated) {
      await this.refreshSessionsRepository.revokeFamily(session.familyId);
      throw new UnauthorizedException(
        'Sessão comprometida. Faça login novamente.'
      );
    }

    await this.syncLastOrganization(user, currentOrganization?.id ?? null);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        isSystemAdmin: user.isSystemAdmin,
        currentOrganization,
        availableOrganizations,
      },
    };
  }

  async revokeRefreshToken(refreshToken?: string): Promise<void> {
    if (!refreshToken) {
      return;
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const session =
      await this.refreshSessionsRepository.findByTokenHash(tokenHash);

    if (session) {
      await this.refreshSessionsRepository.revokeFamily(session.familyId);
    }
  }

  async createSessionForUser(
    user: UserWithActiveOrganizations
  ): Promise<AuthResponseDto> {
    return this.buildAuthSessionResponse(user);
  }

  private async buildAuthSessionResponse(
    user: UserWithActiveOrganizations
  ): Promise<AuthResponseDto> {
    await this.usersRepository.updateLastLogin(user.id);

    const availableOrganizations = await this.getAvailableOrganizations(user);
    const currentOrganization = this.resolveSessionOrganization(
      user,
      availableOrganizations
    );
    const organizationId = currentOrganization?.id;
    const role = currentOrganization?.role;

    const tokens = await this.generateTokens(
      user,
      organizationId,
      role,
      user.isSystemAdmin
    );

    await this.persistRefreshSession(user.id, tokens.refreshToken);
    await this.syncLastOrganization(user, currentOrganization?.id ?? null);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        isSystemAdmin: user.isSystemAdmin,
        currentOrganization,
        availableOrganizations,
      },
    };
  }

  private resolveSessionOrganization(
    user: UserWithActiveOrganizations,
    availableOrganizations: Array<{ id: string; name: string; role: string }>,
    preferredOrganizationId?: string
  ): { id: string; name: string; role: string } | undefined {
    const findEligibleOrganization = (targetId?: string | null) => {
      if (!targetId) {
        return undefined;
      }

      if (user.isSystemAdmin) {
        return availableOrganizations.find(org => org.id === targetId);
      }

      const orgAssoc = user.organizations.find(
        uo => uo.organization.id === targetId && uo.organization.isActive
      );

      if (!orgAssoc) {
        return undefined;
      }

      return {
        id: orgAssoc.organization.id,
        name: orgAssoc.organization.name,
        role: orgAssoc.role,
      };
    };

    const fromPreferred = findEligibleOrganization(preferredOrganizationId);
    if (fromPreferred) {
      return fromPreferred;
    }

    const fromLastOrganization = findEligibleOrganization(
      user.lastOrganizationId
    );
    if (fromLastOrganization) {
      return fromLastOrganization;
    }

    const activeOrgs = user.organizations.filter(
      uo => uo.organization.isActive
    );
    if (activeOrgs.length === 1) {
      const selectedOrg = activeOrgs[0];
      return {
        id: selectedOrg.organization.id,
        name: selectedOrg.organization.name,
        role: selectedOrg.role,
      };
    }

    return undefined;
  }

  private async syncLastOrganization(
    user: UserWithActiveOrganizations,
    nextLastOrganizationId: string | null
  ): Promise<void> {
    if (nextLastOrganizationId === (user.lastOrganizationId ?? null)) {
      return;
    }

    await this.usersRepository.updateLastOrganization(
      user.id,
      nextLastOrganizationId
    );
  }

  async getProfile(userId: string) {
    const user =
      await this.usersRepository.findByIdWithActiveOrganizations(userId);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuário não encontrado ou inativo');
    }

    const availableOrganizations = await this.getAvailableOrganizations(user);

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      isSystemAdmin: user.isSystemAdmin,
      availableOrganizations,
    };
  }

  private async getAvailableOrganizations(user: UserWithActiveOrganizations) {
    if (user.isSystemAdmin) {
      const allOrgs =
        await this.organizationsRepository.findAllActiveSummaries();
      return allOrgs.map(org => ({
        id: org.id,
        name: org.name,
        role: 'OWNER',
      }));
    }

    return user.organizations
      .filter(uo => uo.organization.isActive)
      .map(uo => ({
        id: uo.organization.id,
        name: uo.organization.name,
        role: uo.role,
      }));
  }

  private getRefreshExpiresAt(): Date {
    const rawTtl = this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
      '7d'
    );
    const ttlMs = parseDurationMs(rawTtl, DEFAULT_REFRESH_TTL_MS);
    return new Date(Date.now() + ttlMs);
  }

  private async persistRefreshSession(
    userId: string,
    refreshToken: string,
    familyId: string = randomUUID()
  ) {
    return this.refreshSessionsRepository.create({
      id: randomUUID(),
      userId,
      familyId,
      tokenHash: hashRefreshToken(refreshToken),
      expiresAt: this.getRefreshExpiresAt(),
    });
  }

  private async generateTokens(
    user: UserWithActiveOrganizations,
    organizationId?: string,
    role?: string,
    isSystemAdmin = false
  ) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      organizationId,
      role,
      isSystemAdmin,
    };

    const refreshPayload = {
      ...payload,
      jti: randomUUID(),
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_EXPIRES_IN',
          '15m'
        ) as JwtSignOptions['expiresIn'],
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_REFRESH_EXPIRES_IN',
          '7d'
        ) as JwtSignOptions['expiresIn'],
      }),
    ]);

    return { accessToken, refreshToken };
  }
}
