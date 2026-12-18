import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Mock } from 'vitest';
import {
  OrganizationsRepository,
  TransactionManager,
  UserOrganizationsRepository,
  UsersRepository,
} from '../../infrastructure/database';
import { UserRole } from '../../infrastructure/database/prisma-client';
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
    deleteWithSocialAuth: Mock;
  };
  let userOrganizationsRepository: {
    findAllByOrganization: Mock;
    findByUserAndOrganization: Mock;
    findByUserAndOrganizationWithUser: Mock;
    findByUserAndOrganizationWithFullEntities: Mock;
    create: Mock;
    createWithRelations: Mock;
    updateRole: Mock;
    delete: Mock;
  };
  let organizationsRepository: {
    findById: Mock;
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
      deleteWithSocialAuth: vi.fn(),
    };
    userOrganizationsRepository = {
      findAllByOrganization: vi.fn(),
      findByUserAndOrganization: vi.fn(),
      findByUserAndOrganizationWithUser: vi.fn(),
      findByUserAndOrganizationWithFullEntities: vi.fn(),
      create: vi.fn(),
      createWithRelations: vi.fn(),
      updateRole: vi.fn(),
      delete: vi.fn(),
    };
    organizationsRepository = {
      findById: vi.fn(),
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
    it('permanently deletes a regular user and social auth records inside a transaction', async () => {
      usersRepository.findById.mockResolvedValue({
        id: 'user-2',
        email: 'user@empresa.com',
        name: 'Usuário Comum',
        isSystemAdmin: false,
        isActive: true,
      });
      usersRepository.deleteWithSocialAuth.mockResolvedValue(undefined);

      const result = await service.deleteSystemUser('user-2', 'admin-1');

      expect(transactionManager.run).toHaveBeenCalledTimes(1);
      expect(usersRepository.deleteWithSocialAuth).toHaveBeenCalledWith(
        'user-2',
        'user@empresa.com',
        { __tx: true }
      );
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
      expect(usersRepository.deleteWithSocialAuth).not.toHaveBeenCalled();
    });

    it('rejects deleting a non-existent user with NotFoundException', async () => {
      usersRepository.findById.mockResolvedValue(null);

      await expect(
        service.deleteSystemUser('missing-id', 'admin-1')
      ).rejects.toThrow(new NotFoundException('Usuário não encontrado'));
      expect(usersRepository.deleteWithSocialAuth).not.toHaveBeenCalled();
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
      expect(usersRepository.deleteWithSocialAuth).not.toHaveBeenCalled();
    });
  });
});
