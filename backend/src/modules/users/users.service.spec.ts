import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import type { Mock } from 'vitest';
import * as bcrypt from 'bcryptjs';
import {
  OrganizationsRepository,
  RefreshSessionsRepository,
  TransactionManager,
  UserOrganizationsRepository,
  UsersRepository,
} from '../../infrastructure/database';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { UpdateProfileDto, UpdateUserDto } from './dto/user.dto';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let usersRepository: {
    findById: Mock;
    findByEmail: Mock;
    findByEmailExcludingId: Mock;
    findAllWithOrganizations: Mock;
    create: Mock;
    update: Mock;
    updatePassword: Mock;
    countActiveSystemAdmins: Mock;
    delete: Mock;
  };
  let userOrganizationsRepository: {
    findAllByOrganization: Mock;
    findByUserAndOrganization: Mock;
    findByUserAndOrganizationWithUser: Mock;
    findByUserAndOrganizationWithFullEntities: Mock;
    create: Mock;
    createWithRelations: Mock;
    updateMembership: Mock;
    updateRole: Mock;
    delete: Mock;
  };
  let organizationsRepository: {
    findById: Mock;
  };
  let refreshSessionsRepository: {
    revokeAllForUser: Mock;
  };
  let transactionManager: {
    run: Mock;
  };
  let service: UsersService;

  beforeEach(() => {
    usersRepository = {
      findById: vi.fn(),
      findByEmail: vi.fn(),
      findByEmailExcludingId: vi.fn(),
      findAllWithOrganizations: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updatePassword: vi.fn(),
      countActiveSystemAdmins: vi.fn(),
      delete: vi.fn(),
    };
    userOrganizationsRepository = {
      findAllByOrganization: vi.fn(),
      findByUserAndOrganization: vi.fn(),
      findByUserAndOrganizationWithUser: vi.fn(),
      findByUserAndOrganizationWithFullEntities: vi.fn(),
      create: vi.fn(),
      createWithRelations: vi.fn(),
      updateMembership: vi.fn(),
      updateRole: vi.fn(),
      delete: vi.fn(),
    };
    organizationsRepository = {
      findById: vi.fn(),
    };
    refreshSessionsRepository = {
      revokeAllForUser: vi.fn().mockResolvedValue(1),
    };
    transactionManager = {
      run: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({ __tx: true })
      ),
    };

    service = new UsersService(
      usersRepository as unknown as UsersRepository,
      userOrganizationsRepository as unknown as UserOrganizationsRepository,
      organizationsRepository as unknown as OrganizationsRepository,
      refreshSessionsRepository as unknown as RefreshSessionsRepository,
      transactionManager as unknown as TransactionManager
    );
  });

  describe('getAllUsers', () => {
    it('maps lastLoginAt, createdAt, status and organizations for admin listing', async () => {
      const recentLogin = new Date('2026-12-17T10:00:00.000Z');
      const createdA = new Date('2026-01-10T08:00:00.000Z');
      const updatedA = new Date('2026-12-17T10:00:00.000Z');
      const createdB = new Date('2026-02-15T09:30:00.000Z');

      usersRepository.findAllWithOrganizations.mockResolvedValue([
        {
          id: 'user-1',
          email: 'ana@empresa.com',
          name: 'Ana Silva',
          isSystemAdmin: false,
          isActive: true,
          lastLoginAt: recentLogin,
          createdAt: createdA,
          updatedAt: updatedA,
          organizations: [
            {
              role: UserRole.ADMIN,
              organization: { id: 'org-1', name: 'Empresa Alpha' },
            },
          ],
        },
        {
          id: 'user-2',
          email: 'bruno@empresa.com',
          name: 'Bruno Costa',
          isSystemAdmin: true,
          isActive: true,
          lastLoginAt: null,
          createdAt: createdB,
          updatedAt: createdB,
          organizations: [],
        },
      ]);

      const result = await service.getAllUsers();

      expect(result).toEqual([
        {
          id: 'user-1',
          email: 'ana@empresa.com',
          name: 'Ana Silva',
          isSystemAdmin: false,
          isActive: true,
          lastLoginAt: recentLogin,
          createdAt: createdA,
          updatedAt: updatedA,
          organizations: [
            { id: 'org-1', name: 'Empresa Alpha', role: UserRole.ADMIN },
          ],
        },
        {
          id: 'user-2',
          email: 'bruno@empresa.com',
          name: 'Bruno Costa',
          isSystemAdmin: true,
          isActive: true,
          lastLoginAt: null,
          createdAt: createdB,
          updatedAt: createdB,
          organizations: [],
        },
      ]);
    });
  });

  describe('updateSystemUser', () => {
    it('inactivates a regular user', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
        isSystemAdmin: false,
        isActive: true,
      });
      usersRepository.update.mockResolvedValue({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
        isSystemAdmin: false,
        isActive: false,
      });

      const result = await service.updateSystemUser(
        'user-2',
        { isActive: false },
        'admin-1'
      );

      expect(usersRepository.update).toHaveBeenCalledWith('user-2', {
        isActive: false,
      });
      expect(result.isActive).toBe(false);
    });

    it('reactivates an inactive user', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
        isSystemAdmin: false,
        isActive: false,
      });
      usersRepository.update.mockResolvedValue({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
        isSystemAdmin: false,
        isActive: true,
      });

      const result = await service.updateSystemUser(
        'user-2',
        { isActive: true },
        'admin-1'
      );

      expect(usersRepository.update).toHaveBeenCalledWith('user-2', {
        isActive: true,
      });
      expect(result.isActive).toBe(true);
    });

    it('rejects self-inactivation with ConflictException', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'admin-1',
        email: 'admin@empresa.com',
        name: 'Admin',
        isSystemAdmin: true,
        isActive: true,
      });

      await expect(
        service.updateSystemUser('admin-1', { isActive: false }, 'admin-1')
      ).rejects.toThrow(
        new ConflictException('Você não pode inativar seu próprio usuário')
      );
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('rejects inactivation of the last active system admin', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'admin-2',
        email: 'admin2@empresa.com',
        name: 'Último Admin',
        isSystemAdmin: true,
        isActive: true,
      });
      usersRepository.countActiveSystemAdmins.mockResolvedValue(1);

      await expect(
        service.updateSystemUser('admin-2', { isActive: false }, 'admin-1')
      ).rejects.toThrow(
        new ConflictException(
          'Não é possível inativar o último administrador do sistema ativo'
        )
      );
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('allows inactivating a system admin when another active system admin exists', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'admin-2',
        email: 'admin2@empresa.com',
        name: 'Segundo Admin',
        isSystemAdmin: true,
        isActive: true,
      });
      usersRepository.countActiveSystemAdmins.mockResolvedValue(2);
      usersRepository.update.mockResolvedValue({
        id: 'admin-2',
        email: 'admin2@empresa.com',
        name: 'Segundo Admin',
        isSystemAdmin: true,
        isActive: false,
      });

      const result = await service.updateSystemUser(
        'admin-2',
        { isActive: false },
        'admin-1'
      );

      expect(usersRepository.update).toHaveBeenCalledWith('admin-2', {
        isActive: false,
      });
      expect(result.isActive).toBe(false);
    });
  });

  describe('deleteSystemUser', () => {
    it('permanently deletes a regular user inside a transaction', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
        isSystemAdmin: false,
        isActive: true,
      });
      usersRepository.delete.mockResolvedValue(undefined);

      const result = await service.deleteSystemUser('user-2', 'admin-1');

      expect(transactionManager.run).toHaveBeenCalledTimes(1);
      expect(usersRepository.delete).toHaveBeenCalledWith('user-2', {
        __tx: true,
      });
      expect(result).toEqual({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
      });
    });

    it('rejects self-deletion with ConflictException', async () => {
      await expect(
        service.deleteSystemUser('admin-1', 'admin-1')
      ).rejects.toThrow(
        new ConflictException('Você não pode excluir seu próprio usuário')
      );
      expect(usersRepository.findById).not.toHaveBeenCalled();
      expect(usersRepository.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting a non-existent user with NotFoundException', async () => {
      usersRepository.findById.mockResolvedValue(null);

      await expect(
        service.deleteSystemUser('missing-id', 'admin-1')
      ).rejects.toThrow(new NotFoundException('Usuário não encontrado'));
      expect(usersRepository.delete).not.toHaveBeenCalled();
    });

    it('rejects deleting any system admin with ForbiddenException', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'admin-2',
        email: 'admin2@empresa.com',
        name: 'Outro Admin',
        isSystemAdmin: true,
        isActive: true,
      });

      await expect(
        service.deleteSystemUser('admin-2', 'admin-1')
      ).rejects.toThrow(
        new ForbiddenException(
          'Usuários administradores do sistema não podem ser excluídos'
        )
      );
      expect(transactionManager.run).not.toHaveBeenCalled();
      expect(usersRepository.delete).not.toHaveBeenCalled();
    });
  });

  describe('organization-scoped user management (isolation & role hierarchy)', () => {
    const now = new Date('2026-12-18T12:00:00.000Z');

    it('blocks updating a SystemAdmin user via organizational endpoint with 403', async () => {
      userOrganizationsRepository.findByUserAndOrganizationWithUser.mockResolvedValue(
        {
          userId: 'sys-1',
          organizationId: 'org-1',
          role: UserRole.OWNER,
          isActive: true,
          user: {
            id: 'sys-1',
            email: 'sys@paytrack.com',
            name: 'System Admin',
            isSystemAdmin: true,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        }
      );

      await expect(
        service.update('sys-1', 'org-1', { role: UserRole.VIEWER }, UserRole.OWNER)
      ).rejects.toThrow(
        new ForbiddenException(
          'Não é permitido alterar um administrador do sistema'
        )
      );
      expect(userOrganizationsRepository.updateMembership).not.toHaveBeenCalled();
      expect(usersRepository.update).not.toHaveBeenCalled();
    });

    it('updates only organizational membership and preserves global user account', async () => {
      userOrganizationsRepository.findByUserAndOrganizationWithUser.mockResolvedValue(
        {
          userId: 'user-multi',
          organizationId: 'org-a',
          role: UserRole.ACCOUNTANT,
          isActive: true,
          user: {
            id: 'user-multi',
            email: 'multi@empresa.com',
            name: 'Usuário Multi-Org',
            isSystemAdmin: false,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        }
      );
      userOrganizationsRepository.updateMembership.mockResolvedValue({
        userId: 'user-multi',
        organizationId: 'org-a',
        role: UserRole.VIEWER,
        isActive: false,
      });

      const result = await service.update(
        'user-multi',
        'org-a',
        { role: UserRole.VIEWER, isActive: false },
        UserRole.OWNER
      );

      expect(userOrganizationsRepository.updateMembership).toHaveBeenCalledWith(
        'user-multi',
        'org-a',
        { role: UserRole.VIEWER, isActive: false }
      );
      expect(usersRepository.update).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        id: 'user-multi',
        email: 'multi@empresa.com',
        role: UserRole.VIEWER,
        isActive: false,
      });
    });

    it('blocks ADMIN from creating an OWNER user with 403', async () => {
      await expect(
        service.create(
          'org-1',
          {
            email: 'new-owner@empresa.com',
            password: 'secret',
            name: 'Novo Owner',
            role: UserRole.OWNER,
          },
          UserRole.ADMIN
        )
      ).rejects.toThrow(
        new ForbiddenException(
          'Apenas proprietários podem gerenciar o papel OWNER'
        )
      );
      expect(usersRepository.create).not.toHaveBeenCalled();
    });

    it('blocks ADMIN from promoting a member (or self) to OWNER with 403', async () => {
      userOrganizationsRepository.findByUserAndOrganizationWithUser.mockResolvedValue(
        {
          userId: 'admin-1',
          organizationId: 'org-1',
          role: UserRole.ADMIN,
          isActive: true,
          user: {
            id: 'admin-1',
            email: 'admin@empresa.com',
            name: 'Admin',
            isSystemAdmin: false,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        }
      );

      await expect(
        service.update(
          'admin-1',
          'org-1',
          { role: UserRole.OWNER },
          UserRole.ADMIN
        )
      ).rejects.toThrow(
        new ForbiddenException(
          'Apenas proprietários podem gerenciar o papel OWNER'
        )
      );
      expect(userOrganizationsRepository.updateMembership).not.toHaveBeenCalled();
    });

    it('blocks ADMIN from modifying an existing OWNER with 403', async () => {
      userOrganizationsRepository.findByUserAndOrganizationWithUser.mockResolvedValue(
        {
          userId: 'owner-1',
          organizationId: 'org-1',
          role: UserRole.OWNER,
          isActive: true,
          user: {
            id: 'owner-1',
            email: 'owner@empresa.com',
            name: 'Owner',
            isSystemAdmin: false,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        }
      );

      await expect(
        service.update(
          'owner-1',
          'org-1',
          { role: UserRole.VIEWER },
          UserRole.ADMIN
        )
      ).rejects.toThrow(
        new ForbiddenException(
          'Apenas proprietários podem gerenciar o papel OWNER'
        )
      );
      expect(userOrganizationsRepository.updateMembership).not.toHaveBeenCalled();
    });

    it('blocks ADMIN from removing an existing OWNER with 403', async () => {
      userOrganizationsRepository.findByUserAndOrganizationWithUser.mockResolvedValue(
        {
          userId: 'owner-1',
          organizationId: 'org-1',
          role: UserRole.OWNER,
          isActive: true,
          user: {
            id: 'owner-1',
            email: 'owner@empresa.com',
            name: 'Owner',
            isSystemAdmin: false,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        }
      );

      await expect(
        service.remove('owner-1', 'org-1', 'admin-1', UserRole.ADMIN)
      ).rejects.toThrow(
        new ForbiddenException(
          'Apenas proprietários podem gerenciar o papel OWNER'
        )
      );
      expect(userOrganizationsRepository.delete).not.toHaveBeenCalled();
    });

    it('allows OWNER to remove a non-SystemAdmin member', async () => {
      userOrganizationsRepository.findByUserAndOrganizationWithUser.mockResolvedValue(
        {
          userId: 'viewer-1',
          organizationId: 'org-1',
          role: UserRole.VIEWER,
          isActive: true,
          user: {
            id: 'viewer-1',
            email: 'viewer@empresa.com',
            name: 'Viewer',
            isSystemAdmin: false,
            isActive: true,
            createdAt: now,
            updatedAt: now,
          },
        }
      );

      const result = await service.remove(
        'viewer-1',
        'org-1',
        'owner-1',
        UserRole.OWNER
      );

      expect(userOrganizationsRepository.delete).toHaveBeenCalledWith(
        'viewer-1',
        'org-1'
      );
      expect(result.id).toBe('viewer-1');
    });
  });

  describe('updateProfile and changePassword separation', () => {
    it('rejects password field in UpdateProfileDto via ValidationPipe (400)', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { name: 'Novo Nome', password: 'hackedPassword123' },
          { type: 'body', metatype: UpdateProfileDto }
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects global credential fields in UpdateUserDto via ValidationPipe (400)', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });

      await expect(
        pipe.transform(
          { email: 'hijack@evil.com', password: 'hacked', role: UserRole.VIEWER },
          { type: 'body', metatype: UpdateUserDto }
        )
      ).rejects.toThrow(BadRequestException);
    });

    it('updates only name and email in updateProfile without touching password', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'user-1',
        email: 'old@empresa.com',
        name: 'Antigo',
        password: 'hashed-current-password',
      });
      usersRepository.findByEmailExcludingId.mockResolvedValue(null);
      usersRepository.update.mockResolvedValue({
        id: 'user-1',
        email: 'new@empresa.com',
        name: 'Novo Nome',
      });

      await service.updateProfile('user-1', {
        name: 'Novo Nome',
        email: 'new@empresa.com',
      });

      expect(usersRepository.update).toHaveBeenCalledWith('user-1', {
        name: 'Novo Nome',
        email: 'new@empresa.com',
      });
    });

    it('still requires valid currentPassword in changePassword', async () => {
      const hashed = await bcrypt.hash('correct-password', 10);
      usersRepository.findById.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        password: hashed,
      });

      await expect(
        service.changePassword('user-1', {
          currentPassword: 'wrong-password',
          newPassword: 'new-password-123',
        })
      ).rejects.toThrow(new BadRequestException('Senha atual incorreta'));
      expect(usersRepository.updatePassword).not.toHaveBeenCalled();
    });

    it('revokes all refresh sessions after successful password change', async () => {
      const hashed = await bcrypt.hash('correct-password', 10);
      usersRepository.findById.mockResolvedValue({
        id: 'user-1',
        email: 'user@empresa.com',
        password: hashed,
      });
      usersRepository.updatePassword.mockResolvedValue(undefined);

      await service.changePassword('user-1', {
        currentPassword: 'correct-password',
        newPassword: 'new-password-123',
      });

      expect(usersRepository.updatePassword).toHaveBeenCalledTimes(1);
      expect(refreshSessionsRepository.revokeAllForUser).toHaveBeenCalledWith(
        'user-1'
      );
    });
  });
});
