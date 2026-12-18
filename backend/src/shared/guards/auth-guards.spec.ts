import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Mock } from 'vitest';
import { UsersRepository } from '../../infrastructure/database';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import {
  OrganizationGuard,
  SKIP_ORGANIZATION_CHECK,
} from './organization.guard';

function createHttpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let reflector: { getAllAndOverride: Mock };
  let jwtService: { verifyAsync: Mock };
  let configService: { get: Mock };
  let usersRepository: { findAuthSessionState: Mock };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn().mockReturnValue(false) };
    jwtService = { verifyAsync: vi.fn() };
    configService = { get: vi.fn().mockReturnValue('secret') };
    usersRepository = { findAuthSessionState: vi.fn() };

    guard = new JwtAuthGuard(
      reflector as unknown as Reflector,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      usersRepository as unknown as UsersRepository
    );
  });

  it('rejects with 401 when user was deleted', async () => {
    const request = {
      method: 'GET',
      headers: { authorization: 'Bearer valid-token' },
    };
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@empresa.com',
      organizationId: 'org-1',
      role: UserRole.ADMIN,
      isSystemAdmin: false,
    });
    usersRepository.findAuthSessionState.mockResolvedValue(null);

    await expect(guard.canActivate(createHttpContext(request))).rejects.toThrow(
      new UnauthorizedException('Usuário inativo ou não encontrado')
    );
  });

  it('rejects with 401 when user is inactive', async () => {
    const request = {
      method: 'GET',
      headers: { authorization: 'Bearer valid-token' },
    };
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@empresa.com',
      organizationId: 'org-1',
      role: UserRole.ADMIN,
      isSystemAdmin: false,
    });
    usersRepository.findAuthSessionState.mockResolvedValue({
      id: 'user-1',
      isActive: false,
      isSystemAdmin: false,
      organizationMembership: null,
    });

    await expect(guard.canActivate(createHttpContext(request))).rejects.toThrow(
      new UnauthorizedException('Usuário inativo ou não encontrado')
    );
  });

  it('marks organizationMembershipActive as false when membership was removed', async () => {
    const request: Record<string, unknown> = {
      method: 'GET',
      headers: { authorization: 'Bearer valid-token' },
    };
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@empresa.com',
      organizationId: 'org-1',
      role: UserRole.ADMIN,
      isSystemAdmin: false,
    });
    usersRepository.findAuthSessionState.mockResolvedValue({
      id: 'user-1',
      isActive: true,
      isSystemAdmin: false,
      organizationMembership: null,
    });

    const allowed = await guard.canActivate(createHttpContext(request));

    expect(allowed).toBe(true);
    expect(request.organizationMembershipActive).toBe(false);
  });

  it('marks organizationMembershipActive as true and syncs role when membership and org are active', async () => {
    const request: Record<string, unknown> = {
      method: 'GET',
      headers: { authorization: 'Bearer valid-token' },
    };
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      email: 'user@empresa.com',
      organizationId: 'org-1',
      role: UserRole.VIEWER,
      isSystemAdmin: false,
    });
    usersRepository.findAuthSessionState.mockResolvedValue({
      id: 'user-1',
      isActive: true,
      isSystemAdmin: false,
      organizationMembership: {
        isActive: true,
        role: UserRole.ADMIN,
        organization: { isActive: true },
      },
    });

    const allowed = await guard.canActivate(createHttpContext(request));

    expect(allowed).toBe(true);
    expect(request.organizationMembershipActive).toBe(true);
    expect(request.user).toMatchObject({
      sub: 'user-1',
      role: UserRole.ADMIN,
      isSystemAdmin: false,
    });
  });
});

describe('OrganizationGuard', () => {
  let reflector: { getAllAndOverride: Mock };
  let guard: OrganizationGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn().mockReturnValue(false) };
    guard = new OrganizationGuard(reflector as unknown as Reflector);
  });

  it('throws 403 when organizationMembershipActive is false on org-scoped route', () => {
    const request = {
      method: 'GET',
      user: {
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-1',
        role: UserRole.ADMIN,
        isSystemAdmin: false,
      },
      organizationMembershipActive: false,
    };

    expect(() => guard.canActivate(createHttpContext(request))).toThrow(
      new ForbiddenException('Acesso à organização revogado')
    );
  });

  it('allows routes marked with @SkipOrganizationCheck even when membership was revoked', () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => {
      if (key === IS_PUBLIC_KEY) return false;
      if (key === SKIP_ORGANIZATION_CHECK) return true;
      return false;
    });
    const request = {
      method: 'GET',
      user: {
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-1',
        role: UserRole.ADMIN,
        isSystemAdmin: false,
      },
      organizationMembershipActive: false,
    };

    expect(guard.canActivate(createHttpContext(request))).toBe(true);
  });

  it('allows active regular user with active organization membership', () => {
    const request = {
      method: 'GET',
      user: {
        sub: 'user-1',
        email: 'user@empresa.com',
        organizationId: 'org-1',
        role: UserRole.ADMIN,
        isSystemAdmin: false,
      },
      organizationMembershipActive: true,
    };

    expect(guard.canActivate(createHttpContext(request))).toBe(true);
  });

  it('allows system admin without organizationId', () => {
    const request = {
      method: 'GET',
      user: {
        sub: 'admin-1',
        email: 'admin@empresa.com',
        isSystemAdmin: true,
      },
    };

    expect(guard.canActivate(createHttpContext(request))).toBe(true);
  });
});
