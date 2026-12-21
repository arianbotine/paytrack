import { vi } from 'vitest';
import {
  PayablesRepository,
  ReceivablesRepository,
  TagsRepository,
} from '../../infrastructure/database';
import { ENTITY_COLOR_PALETTE } from '../../shared/utils/entity-colors';
import { TagsService } from './tags.service';

describe('TagsService', () => {
  const organizationId = 'org-1';
  let tagsRepository: {
    findAll: ReturnType<typeof vi.fn>;
    findByName: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  let service: TagsService;

  beforeEach(() => {
    tagsRepository = {
      findAll: vi.fn(),
      findByName: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation((_orgId, data) => ({
        id: 'tag-new',
        organizationId,
        ...data,
      })),
    };

    service = new TagsService(
      tagsRepository as unknown as TagsRepository,
      {} as PayablesRepository,
      {} as ReceivablesRepository
    );
  });

  it('assigns the least used canonical color from organization tags when color is omitted', async () => {
    const usedColors = ENTITY_COLOR_PALETTE.slice(0, 15);
    const expectedColor = ENTITY_COLOR_PALETTE[15];

    tagsRepository.findAll.mockResolvedValue(
      usedColors.map((color, index) => ({
        id: `tag-${index}`,
        color,
      }))
    );

    const created = await service.create(organizationId, {
      name: 'URGENTE',
    });

    expect(tagsRepository.findAll).toHaveBeenCalledWith(organizationId);
    expect(tagsRepository.create).toHaveBeenCalledWith(organizationId, {
      name: 'URGENTE',
      color: expectedColor,
    });
    expect(created.color).toBe(expectedColor);
  });

  it('assigns a fallback color when color is empty or whitespace', async () => {
    const usedColors = ENTITY_COLOR_PALETTE.slice(1);
    const expectedColor = ENTITY_COLOR_PALETTE[0];

    tagsRepository.findAll.mockResolvedValue(
      usedColors.map((color, index) => ({
        id: `tag-${index}`,
        color,
      }))
    );

    await service.create(organizationId, {
      name: 'RECORRENTE',
      color: '  ',
    });

    expect(tagsRepository.findAll).toHaveBeenCalledWith(organizationId);
    expect(tagsRepository.create).toHaveBeenCalledWith(organizationId, {
      name: 'RECORRENTE',
      color: expectedColor,
    });
  });

  it('preserves explicitly provided color without querying existing tags', async () => {
    await service.create(organizationId, {
      name: 'PRIORIDADE',
      color: '#ABCDEF',
    });

    expect(tagsRepository.findAll).not.toHaveBeenCalled();
    expect(tagsRepository.create).toHaveBeenCalledWith(organizationId, {
      name: 'PRIORIDADE',
      color: '#ABCDEF',
    });
  });
});
