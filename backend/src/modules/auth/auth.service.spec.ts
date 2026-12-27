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
  RefreshSessionsRepository,
  TransactionManager,
  UserOrganizationsRepository,
  UsersRepository,
} from '../../infrastructure/database';
import {
  InviteCodePurpose,
  UserRole,
} from '../../infrastructure/database/prisma-client';
import { AuthService, hashRefreshToken } from './auth.service';

describe('AuthService', () => {
  let usersRepository: {
    findByIdWithActiveOrganizations: Mock;
    findByEmailWithActiveOrganizations: Mock;
    findByEmail: Mock;
    create: Mock;
    updateLastLogin: Mock;
    updateLastOrganization: Mock;
  };
  let organizationsRepository: {
    findSummaryById: Mock;
    findAllActiveSummaries: Mock;
    findByDocument: Mock;
    create: Mock;
  };
  let organizationInviteCodesRepository: {
    findByCode: Mock;
    consumeAtomically: Mock;
  };
  let userOrganizationsRepository: {
    findByUserAndOrganization: Mock;
    create: Mock;
  };
  let refreshSessionsRepository: {
    create: Mock;
    findByTokenHash: Mock;
    markRotatedAtomically: Mock;
    revokeByTokenHash: Mock;
    revokeFamily: Mock;
    revokeAllForUser: Mock;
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
      updateLastOrganization: vi.fn(),
    };
    organizationsRepository = {
      findSummaryById: vi.fn(),
      findAllActiveSummaries: vi.fn(),
      findByDocument: vi.fn(),
      create: vi.fn(),
    };
    organizationInviteCodesRepository = {
      findByCode: vi.fn(),
      consumeAtomically: vi.fn(),
    };
    userOrganizationsRepository = {
      findByUserAndOrganization: vi.fn(),
      create: vi.fn(),
    };
    refreshSessionsRepository = {
      create: vi.fn().mockResolvedValue({ id: 'sess-new' }),
      findByTokenHash: vi.fn().mockResolvedValue({
        id: 'sess-1',
        userId: 'user-1',
        familyId: 'fam-1',
        tokenHash: hashRefreshToken('refresh-token'),
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        replacedBySessionId: null,
      }),
      markRotatedAtomically: vi.fn().mockResolvedValue(true),
      revokeByTokenHash: vi.fn().mockResolvedValue(1),
      revokeFamily: vi.fn().mockResolvedValue(1),
      revokeAllForUser: vi.fn().mockResolvedValue(1),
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
      refreshSessionsRepository as unknown as RefreshSessionsRepository,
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
    it('auto-selects single remaining active organization when user was removed from token organization', async () => {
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
        lastOrganizationId: 'org-removed',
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

      expect(result.user.currentOrganization).toEqual({
        id: 'org-remaining',
        name: 'Org Restante',
        role: UserRole.VIEWER,
      });
      expect(result.user.availableOrganizations).toEqual([
        { id: 'org-remaining', name: 'Org Restante', role: UserRole.VIEWER },
      ]);
      expect(usersRepository.updateLastOrganization).toHaveBeenCalledWith(
        'user-1',
        'org-remaining'
      );
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'user-1',
          email: 'user@empresa.com',
          organizationId: 'org-remaining',
          role: UserRole.VIEWER,
          isSystemAdmin: false,
        },
        expect.any(Object)
      );
    });

    it('clears organizationId and stale lastOrganizationId when user loses access and has multiple remaining organizations', async () => {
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
        lastOrganizationId: 'org-removed',
        organizations: [
          {
            role: UserRole.ADMIN,
            organization: { id: 'org-a', name: 'Org A', isActive: true },
          },
          {
            role: UserRole.VIEWER,
            organization: { id: 'org-b', name: 'Org B', isActive: true },
          },
        ],
      });

      const result = await service.refreshTokens('refresh-token');

      expect(result.user.currentOrganization).toBeUndefined();
      expect(result.user.availableOrganizations).toHaveLength(2);
      expect(usersRepository.updateLastOrganization).toHaveBeenCalledWith(
        'user-1',
        null
      );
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

    it('recovers lastOrganizationId when refresh token has no organizationId', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        isSystemAdmin: false,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário Multi-Org',
        isSystemAdmin: false,
        isActive: true,
        lastOrganizationId: 'org-2',
        organizations: [
          {
            role: UserRole.OWNER,
            organization: { id: 'org-1', name: 'Org 1', isActive: true },
          },
          {
            role: UserRole.ADMIN,
            organization: { id: 'org-2', name: 'Org 2', isActive: true },
          },
        ],
      });

      const result = await service.refreshTokens('refresh-token');

      expect(result.user.currentOrganization).toEqual({
        id: 'org-2',
        name: 'Org 2',
        role: UserRole.ADMIN,
      });
      expect(usersRepository.updateLastOrganization).not.toHaveBeenCalled();
      expect(jwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'user-1',
          email: 'user@empresa.com',
          organizationId: 'org-2',
          role: UserRole.ADMIN,
          isSystemAdmin: false,
        },
        expect.any(Object)
      );
    });

    it('recovers active lastOrganizationId with OWNER role for system admin on refresh', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'admin-1',
        email: 'admin@sistema.com',
        isSystemAdmin: true,
      });
      refreshSessionsRepository.findByTokenHash.mockResolvedValue({
        id: 'sess-admin',
        userId: 'admin-1',
        familyId: 'fam-admin',
        tokenHash: hashRefreshToken('refresh-token'),
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: null,
        replacedBySessionId: null,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'admin-1',
        email: 'admin@sistema.com',
        name: 'System Admin',
        isSystemAdmin: true,
        isActive: true,
        lastOrganizationId: 'org-2',
        organizations: [],
      });
      organizationsRepository.findAllActiveSummaries.mockResolvedValue([
        { id: 'org-1', name: 'Org 1' },
        { id: 'org-2', name: 'Org 2' },
      ]);

      const result = await service.refreshTokens('refresh-token');

      expect(result.user.currentOrganization).toEqual({
        id: 'org-2',
        name: 'Org 2',
        role: 'OWNER',
      });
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
      expect(refreshSessionsRepository.revokeFamily).toHaveBeenCalledWith(
        'fam-1'
      );
    });

    it('rotates session atomically in the same family on valid refresh', async () => {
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
            role: UserRole.ADMIN,
            organization: {
              id: 'org-1',
              name: 'Org Ativa',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.refreshTokens('refresh-token');

      expect(refreshSessionsRepository.findByTokenHash).toHaveBeenCalledWith(
        hashRefreshToken('refresh-token')
      );
      expect(
        refreshSessionsRepository.markRotatedAtomically
      ).toHaveBeenCalledWith(
        'sess-1',
        expect.any(String),
        expect.any(Date),
        { __tx: true }
      );
      expect(refreshSessionsRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          familyId: 'fam-1',
          tokenHash: hashRefreshToken(result.refreshToken),
        }),
        { __tx: true }
      );
    });

    it('detects refresh token reuse and revokes entire session family', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        isSystemAdmin: false,
      });
      refreshSessionsRepository.findByTokenHash.mockResolvedValue({
        id: 'sess-old',
        userId: 'user-1',
        familyId: 'fam-compromised',
        tokenHash: hashRefreshToken('reused-token'),
        expiresAt: new Date(Date.now() + 60_000),
        revokedAt: new Date(),
        replacedBySessionId: 'sess-next',
      });

      await expect(service.refreshTokens('reused-token')).rejects.toThrow(
        UnauthorizedException
      );
      expect(refreshSessionsRepository.revokeFamily).toHaveBeenCalledWith(
        'fam-compromised'
      );
      expect(refreshSessionsRepository.create).not.toHaveBeenCalled();
    });

    it('revokes entire family when atomic rotation detects concurrent reuse', async () => {
      jwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'user@empresa.com',
        isSystemAdmin: false,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        name: 'Usuário',
        isSystemAdmin: false,
        isActive: true,
        organizations: [],
      });
      refreshSessionsRepository.markRotatedAtomically.mockResolvedValue(false);

      await expect(service.refreshTokens('refresh-token')).rejects.toThrow(
        UnauthorizedException
      );
      expect(refreshSessionsRepository.revokeFamily).toHaveBeenCalledWith(
        'fam-1'
      );
    });
  });

  describe('revokeRefreshToken (logout)', () => {
    it('revokes session family by refresh token hash', async () => {
      await service.revokeRefreshToken('refresh-token');

      expect(refreshSessionsRepository.findByTokenHash).toHaveBeenCalledWith(
        hashRefreshToken('refresh-token')
      );
      expect(refreshSessionsRepository.revokeFamily).toHaveBeenCalledWith(
        'fam-1'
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

  describe('redeemInviteCode', () => {
    const validInvite = {
      id: 'invite-1',
      organizationId: 'org-1',
      code: 'AB23CD',
      purpose: InviteCodePurpose.JOIN_ORGANIZATION,
      role: UserRole.ACCOUNTANT,
      initialMaxUsers: null,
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
      expect(usersRepository.updateLastOrganization).toHaveBeenCalledWith(
        'user-1',
        'org-1'
      );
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

    it('inspects CREATE_ORGANIZATION code without consuming it', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue({
        ...validInvite,
        organizationId: null,
        organization: null,
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
        initialMaxUsers: 8,
      });

      const result = await service.inspectInviteCode({ code: ' ab2-3cd ' });

      expect(result).toEqual({
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
        organizationName: null,
      });
      expect(
        organizationInviteCodesRepository.consumeAtomically
      ).not.toHaveBeenCalled();
    });

    it('creates organization atomically with initialMaxUsers and links user as OWNER on CREATE_ORGANIZATION redeem', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue({
        ...validInvite,
        organizationId: null,
        organization: null,
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
        initialMaxUsers: 8,
      });
      organizationsRepository.findByDocument.mockResolvedValue(null);
      organizationsRepository.create.mockResolvedValue({
        id: 'org-new',
        name: 'Empresa Nova',
        isActive: true,
        maxUsers: 8,
      });
      organizationInviteCodesRepository.consumeAtomically.mockResolvedValue(
        true
      );
      userOrganizationsRepository.create.mockResolvedValue({
        id: 'uo-new',
        userId: 'user-1',
        organizationId: 'org-new',
        role: UserRole.OWNER,
      });
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'maria@empresa.com',
        name: 'Maria',
        isSystemAdmin: false,
        isActive: true,
        organizations: [
          {
            role: UserRole.OWNER,
            organization: {
              id: 'org-new',
              name: 'Empresa Nova',
              isActive: true,
            },
          },
        ],
      });

      const result = await service.redeemInviteCode('user-1', {
        code: 'AB23CD',
        organizationName: 'Empresa Nova',
        document: '12345678000199',
      });

      expect(organizationsRepository.create).toHaveBeenCalledWith(
        {
          name: 'Empresa Nova',
          document: '12345678000199',
          maxUsers: 8,
        },
        expect.anything()
      );
      expect(
        organizationInviteCodesRepository.consumeAtomically
      ).toHaveBeenCalledWith(
        'invite-1',
        'user-1',
        expect.any(Date),
        expect.anything(),
        'org-new'
      );
      expect(userOrganizationsRepository.create).toHaveBeenCalledWith(
        {
          userId: 'user-1',
          organizationId: 'org-new',
          role: UserRole.OWNER,
        },
        expect.anything()
      );
      expect(result.user.currentOrganization).toEqual({
        id: 'org-new',
        name: 'Empresa Nova',
        role: UserRole.OWNER,
      });
    });

    it('rejects CREATE_ORGANIZATION redeem with duplicate CNPJ without consuming code', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue({
        ...validInvite,
        organizationId: null,
        organization: null,
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
      });
      organizationsRepository.findByDocument.mockResolvedValue({
        id: 'org-existing',
      });

      await expect(
        service.redeemInviteCode('user-1', {
          code: 'AB23CD',
          organizationName: 'Empresa Duplicada',
          document: '12345678000199',
        })
      ).rejects.toThrow(ConflictException);
      expect(organizationsRepository.create).not.toHaveBeenCalled();
      expect(
        organizationInviteCodesRepository.consumeAtomically
      ).not.toHaveBeenCalled();
    });

    it('rejects CREATE_ORGANIZATION redeem without organizationName without consuming code', async () => {
      organizationInviteCodesRepository.findByCode.mockResolvedValue({
        ...validInvite,
        organizationId: null,
        organization: null,
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        role: UserRole.OWNER,
      });

      await expect(
        service.redeemInviteCode('user-1', {
          code: 'AB23CD',
          organizationName: '   ',
        })
      ).rejects.toThrow(BadRequestException);
      expect(organizationsRepository.create).not.toHaveBeenCalled();
      expect(
        organizationInviteCodesRepository.consumeAtomically
      ).not.toHaveBeenCalled();
    });
  });

  describe('session creation and organization persistence', () => {
    it('pre-selects valid lastOrganizationId on login for multi-organization user', async () => {
      const result = await service.createSessionForUser({
        id: 'user-1',
        email: 'multi@empresa.com',
        password: null,
        name: 'Usuário Multi',
        isSystemAdmin: false,
        isActive: true,
        lastLoginAt: null,
        lastOrganizationId: 'org-2',
        createdAt: new Date(),
        updatedAt: new Date(),
        organizations: [
          {
            id: 'uo-1',
            userId: 'user-1',
            organizationId: 'org-1',
            role: UserRole.OWNER,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            organization: { id: 'org-1', name: 'Org 1', isActive: true },
          },
          {
            id: 'uo-2',
            userId: 'user-1',
            organizationId: 'org-2',
            role: UserRole.ACCOUNTANT,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            organization: { id: 'org-2', name: 'Org 2', isActive: true },
          },
        ],
      });

      expect(result.user.currentOrganization).toEqual({
        id: 'org-2',
        name: 'Org 2',
        role: UserRole.ACCOUNTANT,
      });
      expect(usersRepository.updateLastOrganization).not.toHaveBeenCalled();
    });

    it('persists lastOrganizationId when selectOrganization succeeds', async () => {
      usersRepository.findByIdWithActiveOrganizations.mockResolvedValue({
        id: 'user-1',
        email: 'multi@empresa.com',
        name: 'Usuário Multi',
        isSystemAdmin: false,
        isActive: true,
        lastOrganizationId: null,
        organizations: [
          {
            role: UserRole.ADMIN,
            organization: { id: 'org-2', name: 'Org 2', isActive: true },
          },
        ],
      });

      const result = await service.selectOrganization('user-1', {
        organizationId: 'org-2',
      });

      expect(result.user.currentOrganization).toEqual({
        id: 'org-2',
        name: 'Org 2',
        role: UserRole.ADMIN,
      });
      expect(usersRepository.updateLastOrganization).toHaveBeenCalledWith(
        'user-1',
        'org-2'
      );
    });
  });
});
