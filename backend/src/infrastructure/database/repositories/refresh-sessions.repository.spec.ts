import { PrismaService } from '../prisma.service';
import { RefreshSessionsRepository } from './refresh-sessions.repository';

describe('RefreshSessionsRepository', () => {
  let prismaMock: {
    refreshSession: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };
  let repository: RefreshSessionsRepository;

  beforeEach(() => {
    prismaMock = {
      refreshSession: {
        create: vi.fn(),
        findUnique: vi.fn(),
        updateMany: vi.fn(),
      },
    };
    repository = new RefreshSessionsRepository(
      prismaMock as unknown as PrismaService
    );
  });

  it('creates a refresh session with hashed token', async () => {
    const expiresAt = new Date('2026-12-25T00:00:00.000Z');
    prismaMock.refreshSession.create.mockResolvedValue({
      id: 'sess-1',
      userId: 'user-1',
      familyId: 'fam-1',
      tokenHash: 'sha256-hash',
      expiresAt,
      revokedAt: null,
      replacedBySessionId: null,
      createdAt: new Date(),
    });

    const result = await repository.create({
      id: 'sess-1',
      userId: 'user-1',
      familyId: 'fam-1',
      tokenHash: 'sha256-hash',
      expiresAt,
    });

    expect(prismaMock.refreshSession.create).toHaveBeenCalledWith({
      data: {
        id: 'sess-1',
        userId: 'user-1',
        familyId: 'fam-1',
        tokenHash: 'sha256-hash',
        expiresAt,
      },
    });
    expect(result.id).toBe('sess-1');
  });

  it('finds session by tokenHash', async () => {
    prismaMock.refreshSession.findUnique.mockResolvedValue({ id: 'sess-1' });

    const found = await repository.findByTokenHash('sha256-hash');

    expect(prismaMock.refreshSession.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: 'sha256-hash' },
    });
    expect(found).toEqual({ id: 'sess-1' });
  });

  it('atomically marks session rotated only when revokedAt and replacedBySessionId are null', async () => {
    const now = new Date('2026-12-18T12:00:00.000Z');
    prismaMock.refreshSession.updateMany.mockResolvedValueOnce({ count: 1 });

    const rotated = await repository.markRotatedAtomically(
      'sess-1',
      'sess-2',
      now
    );

    expect(rotated).toBe(true);
    expect(prismaMock.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { id: 'sess-1', revokedAt: null, replacedBySessionId: null },
      data: { revokedAt: now, replacedBySessionId: 'sess-2' },
    });

    prismaMock.refreshSession.updateMany.mockResolvedValueOnce({ count: 0 });
    const secondAttempt = await repository.markRotatedAtomically(
      'sess-1',
      'sess-3',
      now
    );
    expect(secondAttempt).toBe(false);
  });

  it('revokes entire session family', async () => {
    const now = new Date('2026-12-18T12:00:00.000Z');
    prismaMock.refreshSession.updateMany.mockResolvedValue({ count: 3 });

    const count = await repository.revokeFamily('fam-1', now);

    expect(count).toBe(3);
    expect(prismaMock.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-1', revokedAt: null },
      data: { revokedAt: now },
    });
  });

  it('revokes all active sessions for a user', async () => {
    const now = new Date('2026-12-18T12:00:00.000Z');
    prismaMock.refreshSession.updateMany.mockResolvedValue({ count: 2 });

    const count = await repository.revokeAllForUser('user-1', now);

    expect(count).toBe(2);
    expect(prismaMock.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: now },
    });
  });
});
