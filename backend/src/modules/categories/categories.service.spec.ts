import { vi } from 'vitest';
import { CategoryType } from '../../infrastructure/database/prisma-client';
import {
  CategoriesRepository,
  PayablesRepository,
  ReceivablesRepository,
} from '../../infrastructure/database';
import { ENTITY_COLOR_PALETTE } from '../../shared/utils/entity-colors';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  const organizationId = 'org-1';
  let categoriesRepository: {
    findAll: ReturnType<typeof vi.fn>;
    findByNameAndType: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  let service: CategoriesService;

  beforeEach(() => {
    categoriesRepository = {
      findAll: vi.fn(),
      findByNameAndType: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation((_orgId, data) => ({
        id: 'cat-new',
        organizationId,
        ...data,
      })),
    };

    service = new CategoriesService(
      categoriesRepository as unknown as CategoriesRepository,
      {} as PayablesRepository,
      {} as ReceivablesRepository
    );
  });

  it('assigns the least used canonical color from active organization categories when color is omitted', async () => {
    const usedColors = ENTITY_COLOR_PALETTE.slice(0, 15);
    const expectedColor = ENTITY_COLOR_PALETTE[15];

    categoriesRepository.findAll.mockResolvedValue(
      usedColors.map((color, index) => ({
        id: `cat-${index}`,
        color,
      }))
    );

    const created = await service.create(organizationId, {
      name: 'ALUGUEL',
      type: CategoryType.PAYABLE,
    });

    expect(categoriesRepository.findAll).toHaveBeenCalledWith(
      organizationId,
      false
    );
    expect(categoriesRepository.create).toHaveBeenCalledWith(organizationId, {
      name: 'ALUGUEL',
      type: CategoryType.PAYABLE,
      color: expectedColor,
    });
    expect(created.color).toBe(expectedColor);
  });

  it('assigns a fallback color when color is an empty or whitespace string', async () => {
    const usedColors = ENTITY_COLOR_PALETTE.slice(1);
    const expectedColor = ENTITY_COLOR_PALETTE[0];

    categoriesRepository.findAll.mockResolvedValue(
      usedColors.map((color, index) => ({
        id: `cat-${index}`,
        color,
      }))
    );

    await service.create(organizationId, {
      name: 'SERVICOS',
      type: CategoryType.RECEIVABLE,
      color: '   ',
    });

    expect(categoriesRepository.findAll).toHaveBeenCalledWith(
      organizationId,
      false
    );
    expect(categoriesRepository.create).toHaveBeenCalledWith(organizationId, {
      name: 'SERVICOS',
      type: CategoryType.RECEIVABLE,
      color: expectedColor,
    });
  });

  it('preserves explicitly provided color without querying existing categories', async () => {
    await service.create(organizationId, {
      name: 'ENERGIA',
      type: CategoryType.PAYABLE,
      color: '#123456',
    });

    expect(categoriesRepository.findAll).not.toHaveBeenCalled();
    expect(categoriesRepository.create).toHaveBeenCalledWith(organizationId, {
      name: 'ENERGIA',
      type: CategoryType.PAYABLE,
      color: '#123456',
    });
  });
});
