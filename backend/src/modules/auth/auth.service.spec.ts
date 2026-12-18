import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Mock } from 'vitest';
import {
  OrganizationInviteCodesRepository,
  OrganizationsRepository,
  TransactionManager,
  UserOrganizationsRepository,
  UsersRepository,
} from '../../infrastructure/database';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let usersRepository: {
    findByIdWithActiveOrganizations: Mock;
    findByEmailWithActiveOrganizations: Mock;
    findByEmail: Mock;
    create: Mock;
    updateLastLogin: Mock;
  };
  let organizationsRepository: {
    findSummaryById: Mock;
    findAllActiveSummaries: Mock;
  };
  let organizationInviteCodesRepository: {
    findByCode: Mock;
    consumeAtomically: Mock;
  };
  let userOrganizationsRepository: {
    findByUserAndOrganization: Mock;
    create: Mock;
  };
  let transactionManager: {
    run: Mock;
  };
  let jwtService: {
    verifyAsync: Mock;
    signAsync: Mock;
  };
  let configService: {
    get: Mock;
  };
  let service: AuthService;

  beforeEach(() => {
    usersRepository = {
      findByIdWithActiveOrganizations: vi.fn(),
      findByEmailWithActiveOrganizations: vi.fn(),
      findByEmail: vi.fn(),
      create: vi.fn(),
      updateLastLogin: vi.fn(),
    };
    organizationsRepository = {
      findSummaryById: vi.fn(),
      findAllActiveSummaries: vi.fn(),
    };
    organizationInviteCodesRepository = {
      findByCode: vi.fn(),
      consumeAtomically: vi.fn(),
    };
    userOrganizationsRepository = {
      findByUserAndOrganization: vi.fn(),
      create: vi.fn(),
    };
    transactionManager = {
      run: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({ __tx: true })
      ),
    };
    jwtService = {
      verifyAsync: vi.fn(),
      signAsync: vi.fn(async (payload: unknown) => JSON.stringify(payload)),
    };
    configService = {
      get: vi.fn((key: string, defaultValue?: string) => defaultValue ?? key),
    };

    service = new AuthService(
      usersRepository as unknown as UsersRepository,
      organizationsRepository as unknown as OrganizationsRepository,
      organizationInviteCodesRepository as unknown as OrganizationInviteCodesRepository,
      userOrganizationsRepository as unknown as UserOrganizationsRepository,
      transactionManager as unknown as TransactionManager,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService
    );
  });

  describe('getProfile', () => {
    it('rejects inactive user with UnauthorizedException', async () => {
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário Inativo',
        isSystemAdmin: false,
        isActive: false,
        organizations: [],
      });

      await expect(service.getProfile('user-1')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects missing user with UnauthorizedException', async () => {
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue(null);

      await expect(service.getProfile('missing-user')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('returns profile and available active organizations for active user', async () => {
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário Ativo',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.ADMIN,
            organization: {
              id: 'org-1',
              name: 'Org Ativa',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.getProfile('user-1');

      expect(result).toEqual({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário Ativo',
        isSystemAdmin: false,
        availableOrganizations: [
          { id: 'org-1', name: 'Org Ativa', role: UserRole.ADMIN },
        ],
      });
    });
  });

  describe('refreshTokens', () => {
    it('clears organizationId and role when user was removed from token organization', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-removed',
        role: UserRole.ADMIN,
        isSystemAdmin: false,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.VIEWER,
            organization: {
              id: 'org-remaining',
              name: 'Org Restante',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.refreshTokens('refresh-token');

      expect(result.user.currentOrganization).toBeUndefined();
      expect(result.user.availableOrganizations).toEqual([
        { id: 'org-remaining', name: 'Org Restante', role: UserRole.VIEWER },
      ]);
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'user-1',
          email: 'user@empresa.com',
          organizationId: undefined,
          role: undefined,
          isSystemAdmin: false,
        },
        expect.any(Object)
      );
    });

    it('clears organizationId and role when token organization is inactive', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-inactive',
        role: UserRole.OWNER,
        isSystemAdmin: false,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.OWNER,
            organization: {
              id: 'org-inactive',
              name: 'Org Inativa',
              isActive: false,
            },
          },
        ],
      });

      const result = await service.refreshTokens('refresh-token');

      expect(result.user.currentOrganization).toBeUndefined();
      expect(result.user.availableOrganizations).toEqual([]);
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'user-1',
          email: 'user@empresa.com',
          organizationId: undefined,
          role: undefined,
          isSystemAdmin: false,
        },
        expect.any(Object)
      );
    });

    it('preserves organizationId and role when membership and organization remain active', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-1',
        role: UserRole.ADMIN,
        isSystemAdmin: false,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.ACCOUNTANT,
            organization: {
              id: 'org-1',
              name: 'Org Ativa',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.refreshTokens('refresh-token');

      expect(result.user.currentOrganization).toEqual({
        id: 'org-1',
        name: 'Org Ativa',
        role: UserRole.ACCOUNTANT,
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'user-1',
          email: 'user@empresa.com',
          organizationId: 'org-1',
          role: UserRole.ACCOUNTANT,
          isSystemAdmin: false,
        },
        expect.any(Object)
      );
    });

    it('rejects refresh when user is inactive', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-1',
        role: UserRole.ADMIN,
        isSystemAdmin: false,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário Inativo',
        isSystemAdmin: false,
        isActive: false,
        organizations: [],
      });

      await expect(service.refreshTokens('refresh-token')).rejects.toThrow(
        UnauthorizedException
      );
    });
  });

  describe('register', () => {
    it('creates active non-admin user with normalized email and returns session without organizations', async () => {
      usersRepository.findByEmail.mockResolvedValue(null);
      usersRepository.create.mockResolvedValue({
        id: 'new-user-1',
        email: 'maria@empresa.com',
        name: 'Maria Silva',
        isSystemAdmin: false,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.register({
        name: '  Maria Silva  ',
        email: '  MARIA@Empresa.COM ',
        password: 'password123',
      });

      expect(usersRepository.findByEmail).toHaveBeenCalledWith(
        'maria@empresa.com'
      );
      expect(usersRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'maria@empresa.com',
          name: 'Maria Silva',
          isActive: true,
          isSystemAdmin: false,
          password: expect.any(String),
        })
      );
      expect(usersRepository.create.mock.calls[0][0].password).not.toBe(
        'password123'
      );
      expect(usersRepository.updateLastLogin).toHaveBeenCalledWith('new-user-1');
      expect(result.user).toEqual({
        id: 'new-user-1',
        email: 'maria@empresa.com',
        name: 'Maria Silva',
        isSystemAdmin: false,
        currentOrganization: undefined,
        availableOrganizations: [],
      });
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('rejects duplicate normalized email with ConflictException', async () => {
      usersRepository.findByEmail.mockResolvedValue({
        id: 'existing-1',
        email: 'maria@empresa.com',
      });

      await expect(
        service.register({
          name: 'Maria',
          email: 'MARIA@empresa.com',
          password: 'password123',
        })
      ).rejects.toThrow(ConflictException);
      expect(usersRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('loginWithGoogle', () => {
    it('auto-provisions active non-admin user without organizations when email is new', async () => {
      usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue(
        null
      );
      usersRepository.create.mockResolvedValue({
        id: 'google-user-1',
        email: 'novo@gmail.com',
        name: 'Novo Usuário',
        isSystemAdmin: false,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.loginWithGoogle(
        '  NOVO@Gmail.com ',
        '  Novo Usuário  '
      );

      expect(
        usersRepository.findByEmailWithActiveOrganizations
      ).toHaveBeenCalledWith('novo@gmail.com');
      expect(usersRepository.create).toHaveBeenCalledWith({
        email: 'novo@gmail.com',
        name: 'Novo Usuário',
        password: null,
        isActive: true,
        isSystemAdmin: false,
      });
      expect(result.user.availableOrganizations).toEqual([]);
      expect(result.user.currentOrganization).toBeUndefined();
    });

    it('falls back to email prefix when Google name is empty', async () => {
      usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue(
        null
      );
      usersRepository.create.mockResolvedValue({
        id: 'google-user-2',
        email: 'contato@gmail.com',
        name: 'contato',
        isSystemAdmin: false,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.loginWithGoogle('contato@gmail.com', '   ');

      expect(usersRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'contato@gmail.com',
          name: 'contato',
        })
      );
    });

    it('authenticates existing active user without recreating account', async () => {
      usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'ativo@empresa.com',
        name: 'Ativo',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.VIEWER,
            organization: {
              id: 'org-1',
              name: 'Org 1',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.loginWithGoogle(
        'ativo@empresa.com',
        'Outro Nome'
      );

      expect(usersRepository.create).not.toHaveBeenCalled();
      expect(result.user.currentOrganization).toEqual({
        id: 'org-1',
        name: 'Org 1',
        role: UserRole.VIEWER,
      });
    });

    it('rejects existing inactive user with UnauthorizedException', async () => {
      usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue({
        id: 'user-2',
        email: 'inativo@empresa.com',
        name: 'Inativo',
        isSystemAdmin: false,
        isActive: false,
        organizations: [],
      });

      await expect(
        service.loginWithGoogle('inativo@empresa.com', 'Inativo')
      ).rejects.toThrow(UnauthorizedException);
      expect(usersRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('redeemInviteCode', () => {
    const validInvite = {
      id: 'invite-1',
      organizationId: 'org-1',
      code: 'AB23CD',
      role: UserRole.ACCOUNTANT,
      expiresAt: new Date(Date.now() + 60 * 60_000),
      usedAt: null,
      revokedAt: null,
      organization: {
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
      },
    };

    it('normalizes code, atomically consumes it, creates membership, and returns scoped session', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue(
        validInvite
      );
      userOrganizationsRepository.findByUserAndOrganization.mockResolvedValue(
        null
      );
      organizationInviteCodesRepository.consumeAtomically.mockResolvedValue(
        true
      );
      userOrganizationsRepository.create.mockResolvedValue({
        id: 'uo-1',
        userId: 'user-1',
        organizationId: 'org-1',
        role: UserRole.ACCOUNTANT,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'maria@empresa.com',
        name: 'Maria',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.ACCOUNTANT,
            organization: {
              id: 'org-1',
              name: 'Organização Alfa',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.redeemInviteCode('user-1', {
        code: ' ab2-3cd ',
      });

      expect(organizationInviteCodesRepository.findByCode).toHaveBeenCalledWith(
        'AB23CD',
        expect.anything()
      );
      expect(
        organizationInviteCodesRepository.consumeAtomically
      ).toHaveBeenCalledWith(
        'invite-1',
        'user-1',
        expect.any(Date),
        expect.anything()
      );
      expect(userOrganizationsRepository.create).toHaveBeenCalledWith(
        {
          userId: 'user-1',
          organizationId: 'org-1',
          role: UserRole.ACCOUNTANT,
        },
        expect.anything()
      );
      expect(result.user.currentOrganization).toEqual({
        id: 'org-1',
        name: 'Organização Alfa',
        role: UserRole.ACCOUNTANT,
      });
    });

    it('rejects malformed, missing, expired, revoked, used, or inactive-org codes with generic BadRequestException', async () => {
      await expect(
        service.redeemInviteCode('user-1', { code: 'AB2' })
      ).rejects.toThrow('Código de acesso inválido, expirado ou já utilizado');

      organizationInviteCodesRepository.findByCode.mockResolvedValueOnce(null);
      await expect(
        service.redeemInviteCode('user-1', { code: 'AB23CD' })
      ).rejects.toThrow(BadRequestException);

      organizationInviteCodesRepository.findByCode.mockResolvedValueOnce({
        ...validInvite,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(
        service.redeemInviteCode('user-1', { code: 'AB23CD' })
      ).rejects.toThrow(BadRequestException);

      organizationInviteCodesRepository.findByCode.mockResolvedValueOnce({
        ...validInvite,
        revokedAt: new Date(),
      });
      await expect(
        service.redeemInviteCode('user-1', { code: 'AB23CD' })
      ).rejects.toThrow(BadRequestException);

      organizationInviteCodesRepository.findByCode.mockResolvedValueOnce({
        ...validInvite,
        usedAt: new Date(),
      });
      await expect(
        service.redeemInviteCode('user-1', { code: 'AB23CD' })
      ).rejects.toThrow(BadRequestException);

      organizationInviteCodesRepository.findByCode.mockResolvedValueOnce({
        ...validInvite,
        organization: { ...validInvite.organization, isActive: false },
      });
      await expect(
        service.redeemInviteCode('user-1', { code: 'AB23CD' })
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException without consuming code when user is already a member', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue(
        validInvite
      );
      userOrganizationsRepository.findByUserAndOrganization.mockResolvedValue({
        id: 'existing-membership',
      });

      await expect(
        service.redeemInviteCode('user-1', { code: 'AB23CD' })
      ).rejects.toThrow(ConflictException);
      expect(
        organizationInviteCodesRepository.consumeAtomically
      ).not.toHaveBeenCalled();
      expect(userOrganizationsRepository.create).not.toHaveBeenCalled();
    });

    it('rejects concurrent second redemption when atomic consume returns false', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue(
        validInvite
      );
      userOrganizationsRepository.findByUserAndOrganization.mockResolvedValue(
        null
      );
      organizationInviteCodesRepository.consumeAtomically.mockResolvedValue(
        false
      );

      await expect(
        service.redeemInviteCode('user-2', { code: 'AB23CD' })
      ).rejects.toThrow(BadRequestException);
      expect(userOrganizationsRepository.create).not.toHaveBeenCalled();
    });
  });
});
