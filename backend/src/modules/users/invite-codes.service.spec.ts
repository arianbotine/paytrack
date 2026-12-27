import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import type { Mock } from 'vitest';
import {
  OrganizationInviteCodesRepository,
  OrganizationsRepository,
  TransactionManager,
} from '../../infrastructure/database';
import {
  InviteCodePurpose,
  UserRole,
} from '../../infrastructure/database/prisma-client';
import { RolesGuard } from '../../shared/guards';
import {
  AdminInviteCodesController,
  UserInviteCodesController,
} from './invite-codes.controller';
import {
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  InviteCodesService,
  normalizeInviteCode,
  resolveInviteCodeStatus,
} from './invite-codes.service';

const makeRecord = (
  overrides: Partial<{
    id: string;
    organizationId: string | null;
    code: string;
    purpose: InviteCodePurpose;
    role: UserRole;
    initialMaxUsers: number | null;
    expiresAt: Date;
    createdAt: Date;
    usedAt: Date | null;
    revokedAt: Date | null;
    organization: { id: string; name: string; isActive: boolean } | null;
  }> = {}
) => {
  const organizationId =
    overrides.organizationId === undefined ? 'org-1' : overrides.organizationId;
  return {
    id: overrides.id ?? 'invite-1',
    organizationId,
    code: overrides.code ?? 'AB23CD',
    purpose: overrides.purpose ?? InviteCodePurpose.JOIN_ORGANIZATION,
    role: overrides.role ?? UserRole.VIEWER,
    initialMaxUsers:
      overrides.initialMaxUsers === undefined
        ? null
        : overrides.initialMaxUsers,
    expiresAt: overrides.expiresAt ?? new Date(Date.now() + 60 * 60_000),
    createdById: 'owner-1',
    usedAt: overrides.usedAt ?? null,
    usedById: null,
    revokedAt: overrides.revokedAt ?? null,
    createdAt: overrides.createdAt ?? new Date(),
    organization:
      overrides.organization === undefined
        ? organizationId
          ? {
              id: organizationId,
              name: 'Organização Alfa',
              isActive: true,
            }
          : null
        : overrides.organization,
    createdBy: {
      id: 'owner-1',
      name: 'Dono',
      email: 'owner@alfa.com',
    },
    usedBy: null,
  };
};

describe('InviteCodesService', () => {
  let inviteCodesRepository: {
    tryCreate: Mock;
    findAllByOrganization: Mock;
    findAll: Mock;
    findById: Mock;
    findByIdAndOrganization: Mock;
    markRevoked: Mock;
    countActiveByOrganization: Mock;
  };
  let organizationsRepository: {
    findSummaryById: Mock;
    lockSummaryForUpdate: Mock;
    countActiveUsers: Mock;
  };
  let transactionManager: {
    run: Mock;
  };
  let service: InviteCodesService;

  beforeEach(() => {
    inviteCodesRepository = {
      tryCreate: vi.fn(),
      findAllByOrganization: vi.fn(),
      findAll: vi.fn(),
      findById: vi.fn(),
      findByIdAndOrganization: vi.fn(),
      markRevoked: vi.fn(),
      countActiveByOrganization: vi.fn().mockResolvedValue(0),
    };
    organizationsRepository = {
      findSummaryById: vi.fn(),
      lockSummaryForUpdate: vi.fn(),
      countActiveUsers: vi.fn().mockResolvedValue(1),
    };
    transactionManager = {
      run: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({ __tx: true })
      ),
    };

    service = new InviteCodesService(
      inviteCodesRepository as unknown as OrganizationInviteCodesRepository,
      organizationsRepository as unknown as OrganizationsRepository,
      transactionManager as unknown as TransactionManager
    );
  });

  describe('helpers', () => {
    it('normalizes spaces, hyphens, and lowercase characters', () => {
      expect(normalizeInviteCode(' ab2-3cd ')).toBe('AB23CD');
      expect(normalizeInviteCode('a b - c d 2 3')).toBe('ABCD23');
    });

    it('derives ACTIVE, USED, EXPIRED, and REVOKED statuses', () => {
      const now = new Date('2026-12-18T12:00:00.000Z');
      const future = new Date('2026-12-18T14:00:00.000Z');
      const past = new Date('2026-12-18T11:00:00.000Z');

      expect(
        resolveInviteCodeStatus(
          { expiresAt: future, usedAt: null, revokedAt: null },
          now
        )
      ).toBe('ACTIVE');
      expect(
        resolveInviteCodeStatus(
          { expiresAt: future, usedAt: now, revokedAt: null },
          now
        )
      ).toBe('USED');
      expect(
        resolveInviteCodeStatus(
          { expiresAt: past, usedAt: null, revokedAt: null },
          now
        )
      ).toBe('EXPIRED');
      expect(
        resolveInviteCodeStatus(
          { expiresAt: future, usedAt: null, revokedAt: now },
          now
        )
      ).toBe('REVOKED');
    });
  });

  describe('createForOrganization', () => {
    it('generates a 6-character unambiguous code and returns UTC ISO timestamps', async () => {
      organizationsRepository.lockSummaryForUpdate.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: null,
      });
      inviteCodesRepository.tryCreate.mockImplementation(async data =>
        makeRecord({
          code: data.code,
          role: data.role,
          expiresAt: data.expiresAt,
          organizationId: data.organizationId,
          purpose: data.purpose,
        })
      );

      const result = await service.createForOrganization('org-1', 'owner-1', {
        role: UserRole.ACCOUNTANT,
        expiresInMinutes: 120,
      });

      expect(result.code).toHaveLength(INVITE_CODE_LENGTH);
      for (const ch of result.code) {
        expect(INVITE_CODE_ALPHABET).toContain(ch);
        expect('0O1IL').not.toContain(ch);
      }
      expect(result.purpose).toBe(InviteCodePurpose.JOIN_ORGANIZATION);
      expect(result.role).toBe(UserRole.ACCOUNTANT);
      expect(result.status).toBe('ACTIVE');
      expect(new Date(result.expiresAt).toISOString()).toBe(result.expiresAt);
    });

    it('rejects generation with ConflictException when active users plus active codes reach maxUsers', async () => {
      organizationsRepository.lockSummaryForUpdate.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: 5,
      });
      organizationsRepository.countActiveUsers.mockResolvedValue(3);
      inviteCodesRepository.countActiveByOrganization.mockResolvedValue(2);

      await expect(
        service.createForOrganization('org-1', 'owner-1', {
          role: UserRole.VIEWER,
          expiresInMinutes: 60,
        })
      ).rejects.toThrow(ConflictException);
      expect(inviteCodesRepository.tryCreate).not.toHaveBeenCalled();
    });

    it('allows generation when active users plus active codes are below maxUsers', async () => {
      organizationsRepository.lockSummaryForUpdate.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: 5,
      });
      organizationsRepository.countActiveUsers.mockResolvedValue(3);
      inviteCodesRepository.countActiveByOrganization.mockResolvedValue(1);
      inviteCodesRepository.tryCreate.mockResolvedValue(
        makeRecord({ code: 'QW23ER' })
      );

      const result = await service.createForOrganization('org-1', 'owner-1', {
        role: UserRole.VIEWER,
        expiresInMinutes: 60,
      });

      expect(result.code).toBe('QW23ER');
      expect(inviteCodesRepository.tryCreate).toHaveBeenCalledTimes(1);
    });

    it('retries generation when a unique code collision occurs', async () => {
      organizationsRepository.lockSummaryForUpdate.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: null,
      });
      inviteCodesRepository.tryCreate
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(makeRecord({ code: 'ZX98YU' }));

      const result = await service.createForOrganization('org-1', 'owner-1', {
        role: UserRole.VIEWER,
        expiresInMinutes: 60,
      });

      expect(inviteCodesRepository.tryCreate).toHaveBeenCalledTimes(2);
      expect(result.code).toBe('ZX98YU');
    });

    it('throws InternalServerErrorException after exhausting collision retries', async () => {
      organizationsRepository.lockSummaryForUpdate.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: null,
      });
      inviteCodesRepository.tryCreate.mockResolvedValue(null);

      await expect(
        service.createForOrganization('org-1', 'owner-1', {
          role: UserRole.VIEWER,
          expiresInMinutes: 60,
        })
      ).rejects.toThrow(InternalServerErrorException);
      expect(inviteCodesRepository.tryCreate).toHaveBeenCalledTimes(5);
    });

    it('rejects expiration outside 1..1440 minutes', async () => {
      await expect(
        service.createForOrganization('org-1', 'owner-1', {
          role: UserRole.VIEWER,
          expiresInMinutes: 0,
        })
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createForOrganization('org-1', 'owner-1', {
          role: UserRole.VIEWER,
          expiresInMinutes: 1441,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects missing or inactive organization', async () => {
      organizationsRepository.lockSummaryForUpdate.mockResolvedValueOnce(null);
      await expect(
        service.createForOrganization('org-missing', 'admin-1', {
          role: UserRole.OWNER,
          expiresInMinutes: 60,
        })
      ).rejects.toThrow(NotFoundException);

      organizationsRepository.lockSummaryForUpdate.mockResolvedValueOnce({
        id: 'org-inactive',
        name: 'Org Inativa',
        isActive: false,
        maxUsers: null,
      });
      await expect(
        service.createForOrganization('org-inactive', 'admin-1', {
          role: UserRole.OWNER,
          expiresInMinutes: 60,
        })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('createAsAdmin (CREATE_ORGANIZATION)', () => {
    it('creates a CREATE_ORGANIZATION code with role OWNER, null organizationId, and optional initialMaxUsers', async () => {
      inviteCodesRepository.tryCreate.mockImplementation(async data =>
        makeRecord({
          code: data.code,
          purpose: data.purpose,
          role: data.role,
          organizationId: data.organizationId,
          initialMaxUsers: data.initialMaxUsers,
          organization: null,
        })
      );

      const result = await service.createAsAdmin('sysadmin-1', {
        purpose: InviteCodePurpose.CREATE_ORGANIZATION,
        initialMaxUsers: 10,
        expiresInMinutes: 180,
      });

      expect(result.purpose).toBe(InviteCodePurpose.CREATE_ORGANIZATION);
      expect(result.role).toBe(UserRole.OWNER);
      expect(result.organization).toBeNull();
      expect(result.initialMaxUsers).toBe(10);
      expect(
        organizationsRepository.lockSummaryForUpdate
      ).not.toHaveBeenCalled();
    });

    it('rejects invalid initialMaxUsers on CREATE_ORGANIZATION', async () => {
      await expect(
        service.createAsAdmin('sysadmin-1', {
          purpose: InviteCodePurpose.CREATE_ORGANIZATION,
          initialMaxUsers: 0,
          expiresInMinutes: 60,
        })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getOrganizationCapacity', () => {
    it('returns capacity summary with remaining slots and limit flag', async () => {
      organizationsRepository.findSummaryById.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: 5,
      });
      organizationsRepository.countActiveUsers.mockResolvedValue(3);
      inviteCodesRepository.countActiveByOrganization.mockResolvedValue(2);

      const capacity = await service.getOrganizationCapacity('org-1');

      expect(capacity).toEqual({
        maxUsers: 5,
        activeUsersCount: 3,
        activeCodesCount: 2,
        usedSlots: 5,
        remainingSlots: 0,
        isAtLimit: true,
      });
    });

    it('returns unlimited capacity when maxUsers is null', async () => {
      organizationsRepository.findSummaryById.mockResolvedValue({
        id: 'org-1',
        name: 'Organização Alfa',
        isActive: true,
        maxUsers: null,
      });
      organizationsRepository.countActiveUsers.mockResolvedValue(4);
      inviteCodesRepository.countActiveByOrganization.mockResolvedValue(1);

      const capacity = await service.getOrganizationCapacity('org-1');

      expect(capacity).toEqual({
        maxUsers: null,
        activeUsersCount: 4,
        activeCodesCount: 1,
        usedSlots: 5,
        remainingSlots: null,
        isAtLimit: false,
      });
    });
  });

  describe('revocation and tenant isolation', () => {
    it('revokes an active code belonging to the caller organization', async () => {
      const record = makeRecord({ id: 'invite-1', organizationId: 'org-1' });
      inviteCodesRepository.findByIdAndOrganization.mockResolvedValue(record);
      inviteCodesRepository.markRevoked.mockImplementation(
        async (_id, revokedAt) => makeRecord({ ...record, revokedAt })
      );

      const result = await service.revokeForOrganization('invite-1', 'org-1');

      expect(
        inviteCodesRepository.findByIdAndOrganization
      ).toHaveBeenCalledWith('invite-1', 'org-1');
      expect(result.status).toBe('REVOKED');
      expect(result.revokedAt).not.toBeNull();
    });

    it('rejects cross-tenant revocation with NotFoundException without leaking existence', async () => {
      inviteCodesRepository.findByIdAndOrganization.mockResolvedValue(null);

      await expect(
        service.revokeForOrganization('invite-from-org-2', 'org-1')
      ).rejects.toThrow(NotFoundException);
      expect(inviteCodesRepository.markRevoked).not.toHaveBeenCalled();
    });

    it('rejects revoking already used, revoked, or expired codes', async () => {
      inviteCodesRepository.findById.mockResolvedValueOnce(
        makeRecord({ usedAt: new Date() })
      );
      await expect(service.revokeAsAdmin('invite-used')).rejects.toThrow(
        BadRequestException
      );

      inviteCodesRepository.findById.mockResolvedValueOnce(
        makeRecord({ revokedAt: new Date() })
      );
      await expect(service.revokeAsAdmin('invite-revoked')).rejects.toThrow(
        BadRequestException
      );

      inviteCodesRepository.findById.mockResolvedValueOnce(
        makeRecord({ expiresAt: new Date(Date.now() - 60_000) })
      );
      await expect(service.revokeAsAdmin('invite-expired')).rejects.toThrow(
        BadRequestException
      );
    });
  });

  describe('controller authorization metadata', () => {
    const createExecutionContext = (
      controllerClass: unknown,
      handler: unknown,
      user: { role?: UserRole; isSystemAdmin?: boolean }
    ): ExecutionContext =>
      ({
        getClass: () => controllerClass,
        getHandler: () => handler,
        switchToHttp: () => ({
          getRequest: () => ({ method: 'POST', user }),
        }),
      }) as unknown as ExecutionContext;

    it('allows OWNER and blocks ADMIN, ACCOUNTANT, and VIEWER on UserInviteCodesController', () => {
      const guard = new RolesGuard(new Reflector());

      expect(
        guard.canActivate(
          createExecutionContext(
            UserInviteCodesController,
            UserInviteCodesController.prototype.create,
            { role: UserRole.OWNER, isSystemAdmin: false }
          )
        )
      ).toBe(true);

      for (const blockedRole of [
        UserRole.ADMIN,
        UserRole.ACCOUNTANT,
        UserRole.VIEWER,
      ]) {
        expect(() =>
          guard.canActivate(
            createExecutionContext(
              UserInviteCodesController,
              UserInviteCodesController.prototype.create,
              { role: blockedRole, isSystemAdmin: false }
            )
          )
        ).toThrow(ForbiddenException);
      }
    });

    it('protects AdminInviteCodesController with SystemAdminGuard', () => {
      const guards = Reflect.getMetadata(
        '__guards__',
        AdminInviteCodesController
      );
      expect(guards).toBeDefined();
      expect(guards.length).toBeGreaterThan(0);
    });
  });
});
