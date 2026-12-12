import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import {
  OrganizationsRepository,
  UsersRepository,
  UserWithActiveOrganizations,
} from '../../infrastructure/database';
import {
  AuthResponseDto,
  JwtPayload,
  LoginDto,
  SelectOrganizationDto,
} from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly organizationsRepository: OrganizationsRepository,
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

    await this.usersRepository.updateLastLogin(user.id);

    const activeOrgs = user.organizations.filter(
      uo => uo.organization.isActive
    );
    const availableOrganizations = await this.getAvailableOrganizations(user);

    let currentOrganization = undefined;
    let organizationId = undefined;
    let role = undefined;

    if (activeOrgs.length === 1) {
      const selectedOrg = activeOrgs[0];
      currentOrganization = {
        id: selectedOrg.organization.id,
        name: selectedOrg.organization.name,
        role: selectedOrg.role,
      };
      organizationId = selectedOrg.organization.id;
      role = selectedOrg.role;
    }

    const tokens = await this.generateTokens(
      user,
      organizationId,
      role,
      user.isSystemAdmin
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
    const payload = await this.jwtService.verifyAsync<JwtPayload>(
      refreshToken,
      {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      }
    );

    const user = await this.usersRepository.findByIdWithActiveOrganizations(
      payload.sub
    );

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Token inválido');
    }

    const availableOrganizations = await this.getAvailableOrganizations(user);

    let currentOrganization = undefined;
    let role = undefined;

    if (payload.organizationId) {
      const orgAssoc = user.organizations.find(
        uo => uo.organization.id === payload.organizationId
      );
      if (orgAssoc && orgAssoc.organization.isActive) {
        currentOrganization = {
          id: orgAssoc.organization.id,
          name: orgAssoc.organization.name,
          role: orgAssoc.role,
        };
        role = orgAssoc.role;
      }
    }

    const tokens = await this.generateTokens(
      user,
      payload.organizationId,
      role,
      user.isSystemAdmin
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

  /**
   * Autentica um usuário pelo e-mail após validação OAuth via better-auth.
   * Não verifica senha — a identidade já foi confirmada pelo Google.
   */
  async loginWithGoogle(email: string): Promise<AuthResponseDto> {
    const user =
      await this.usersRepository.findByEmailWithActiveOrganizations(email);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuário não encontrado ou inativo');
    }

    await this.usersRepository.updateLastLogin(user.id);

    const activeOrgs = user.organizations.filter(
      uo => uo.organization.isActive
    );
    const availableOrganizations = await this.getAvailableOrganizations(user);

    let currentOrganization = undefined;
    let organizationId = undefined;
    let role = undefined;

    if (activeOrgs.length === 1) {
      const selectedOrg = activeOrgs[0];
      currentOrganization = {
        id: selectedOrg.organization.id,
        name: selectedOrg.organization.name,
        role: selectedOrg.role,
      };
      organizationId = selectedOrg.organization.id;
      role = selectedOrg.role;
    }

    const tokens = await this.generateTokens(
      user,
      organizationId,
      role,
      user.isSystemAdmin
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

  async getProfile(userId: string) {
    const user =
      await this.usersRepository.findByIdWithActiveOrganizations(userId);

    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado');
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

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('JWT_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_EXPIRES_IN',
          '15m'
        ) as JwtSignOptions['expiresIn'],
      }),
      this.jwtService.signAsync(payload, {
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
