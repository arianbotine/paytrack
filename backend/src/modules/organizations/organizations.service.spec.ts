import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Mock } from 'vitest';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { OrganizationsRepository } from '../../infrastructure/database';
import { OrganizationsService } from './organizations.service';

describe('OrganizationsService', () => {
  let organizationsRepository: {
    findById: Mock;
    findByDocument: Mock;
    findAllWithCounts: Mock;
    create: Mock;
    update: Mock;
    findByIdWithUsers: Mock;
  };
  let service: OrganizationsService;

  beforeEach(() => {
    organizationsRepository = {
      findById: vi.fn(),
      findByDocument: vi.fn(),
      findAllWithCounts: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findByIdWithUsers: vi.fn(),
    };
    service = new OrganizationsService(
      organizationsRepository as unknown as OrganizationsRepository
    );
  });

  it('returns organizations with activeUsersCount, activeCodesCount, and maxUsers', async () => {
    organizationsRepository.findAllWithCounts.mockResolvedValue([
      {
        id: 'org-1',
        name: 'Empresa Alfa',
        isActive: true,
        maxUsers: 5,
        activeUsersCount: 3,
        activeCodesCount: 1,
        _count: { users: 4, payables: 10, receivables: 5 },
      },
    ]);

    const result = await service.findAll();

    expect(result[0].maxUsers).toBe(5);
    expect(result[0].activeUsersCount).toBe(3);
    expect(result[0].activeCodesCount).toBe(1);
  });

  it('persists maxUsers when creating and updating an organization', async () => {
    organizationsRepository.findByDocument.mockResolvedValue(null);
    organizationsRepository.create.mockResolvedValue({
      id: 'org-1',
      name: 'Empresa Alfa',
      maxUsers: 10,
    });

    await service.create({ name: 'Empresa Alfa', maxUsers: 10 });
    expect(organizationsRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Empresa Alfa', maxUsers: 10 })
    );

    organizationsRepository.findById.mockResolvedValue({
      id: 'org-1',
      name: 'Empresa Alfa',
      document: null,
      maxUsers: 10,
    });
    organizationsRepository.update.mockResolvedValue({
      id: 'org-1',
      name: 'Empresa Alfa',
      maxUsers: null,
    });

    await service.update('org-1', { maxUsers: null });
    expect(organizationsRepository.update).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ maxUsers: null })
    );
  });

  it('rejects duplicate CNPJ when creating an organization', async () => {
    organizationsRepository.findByDocument.mockResolvedValue({
      id: 'org-existing',
    });

    await expect(
      service.create({ name: 'Duplicada', document: '12345678000199' })
    ).rejects.toThrow(ConflictException);
  });

  it('allows OWNER to enable and disable schedulingEnabled', async () => {
    organizationsRepository.findById.mockResolvedValue({
      id: 'org-1',
      name: 'Clínica Equilíbrio',
      document: null,
      schedulingEnabled: false,
    });
    organizationsRepository.update.mockResolvedValue({
      id: 'org-1',
      schedulingEnabled: true,
    });

    const result = await service.update(
      'org-1',
      { schedulingEnabled: true },
      UserRole.OWNER
    );

    expect(result.schedulingEnabled).toBe(true);
    expect(organizationsRepository.update).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ schedulingEnabled: true })
    );
  });

  it('rejects ADMIN attempting to change schedulingEnabled', async () => {
    await expect(
      service.update('org-1', { schedulingEnabled: true }, UserRole.ADMIN)
    ).rejects.toThrow(ForbiddenException);

    expect(organizationsRepository.update).not.toHaveBeenCalled();
  });

  it('allows ADMIN to update notification settings when schedulingEnabled is omitted', async () => {
    organizationsRepository.findById.mockResolvedValue({
      id: 'org-1',
      name: 'Clínica Equilíbrio',
      document: '12345678000199',
      schedulingEnabled: false,
    });
    organizationsRepository.update.mockResolvedValue({
      id: 'org-1',
      notificationLeadDays: 10,
    });

    const result = await service.update(
      'org-1',
      { notificationLeadDays: 10 },
      UserRole.ADMIN
    );

    expect(result.notificationLeadDays).toBe(10);
    expect(organizationsRepository.update).toHaveBeenCalledWith('org-1', {
      notificationLeadDays: 10,
    });
  });
});
