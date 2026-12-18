import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Mock } from 'vitest';
import {
  OrganizationsRepository,
  UsersRepository,
} from '../../infrastructure/database';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let usersRepository: {
    findByIdWithActiveOrganizations: Mock;
    findByEmailWithActiveOrganizations: Mock;
    updateLastLogin: Mock;
  };
  let organizationsRepository: {
    findSummaryById: Mock;
    findAllActiveSummaries: Mock;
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
      updateLastLogin: vi.fn(),
    };
    organizationsRepository = {
      findSummaryById: vi.fn(),
      findAllActiveSummaries: vi.fn(),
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
});
