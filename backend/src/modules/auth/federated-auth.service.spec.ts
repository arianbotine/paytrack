import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { Mock } from 'vitest';
import {
  TransactionManager,
  UserIdentitiesRepository,
  UsersRepository,
} from '../../infrastructure/database';
import { AuthProvider } from '../../infrastructure/database/prisma-client';
import { AuthService } from './auth.service';
import { FederatedAuthService } from './federated-auth.service';
import { VerifiedExternalIdentity } from './providers/verified-external-identity.interface';

describe('FederatedAuthService', () => {
  let usersRepository: {
    findByEmailWithActiveOrganizations: Mock;
    create: Mock;
  };
  let userIdentitiesRepository: {
    findByProviderAccount: Mock;
    create: Mock;
    updateProviderEmail: Mock;
  };
  let transactionManager: {
    run: Mock;
  };
  let authService: {
    createSessionForUser: Mock;
  };
  let service: FederatedAuthService;

  const baseIdentity: VerifiedExternalIdentity = {
    provider: AuthProvider.GOOGLE,
    providerAccountId: 'google-sub-123',
    email: 'Maria@Empresa.com',
    emailVerified: true,
    name: 'Maria Silva',
  };

  const sessionResponse = {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    user: {
      id: 'user-1',
      email: 'maria@empresa.com',
      name: 'Maria Silva',
      isSystemAdmin: false,
      availableOrganizations: [],
    },
  };

  beforeEach(() => {
    usersRepository = {
      findByEmailWithActiveOrganizations: vi.fn(),
      create: vi.fn(),
    };
    userIdentitiesRepository = {
      findByProviderAccount: vi.fn(),
      create: vi.fn(),
      updateProviderEmail: vi.fn(),
    };
    transactionManager = {
      run: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({ __tx: true })
      ),
    };
    authService = {
      createSessionForUser: vi.fn().mockResolvedValue(sessionResponse),
    };

    service = new FederatedAuthService(
      usersRepository as unknown as UsersRepository,
      userIdentitiesRepository as unknown as UserIdentitiesRepository,
      transactionManager as unknown as TransactionManager,
      authService as unknown as AuthService
    );
  });

  it('rejects unverified external email before any database lookup', async () => {
    await expect(
      service.authenticate({
        ...baseIdentity,
        emailVerified: false,
      })
    ).rejects.toThrow(
      new UnauthorizedException('O e-mail da conta externa não está verificado')
    );

    expect(userIdentitiesRepository.findByProviderAccount).not.toHaveBeenCalled();
    expect(usersRepository.findByEmailWithActiveOrganizations).not.toHaveBeenCalled();
  });

  it('authenticates existing linked identity by (provider, providerAccountId) even when provider email changed', async () => {
    const existingUser = {
      id: 'user-1',
      email: 'maria.antigo@empresa.com',
      name: 'Maria Silva',
      password: 'hashed-password',
      isActive: true,
      isSystemAdmin: false,
      organizations: [],
    };
    userIdentitiesRepository.findByProviderAccount.mockResolvedValue({
      id: 'identity-1',
      userId: 'user-1',
      provider: AuthProvider.GOOGLE,
      providerAccountId: 'google-sub-123',
      providerEmail: 'maria.antigo@empresa.com',
      user: existingUser,
    });

    const result = await service.authenticate({
      ...baseIdentity,
      email: 'maria.novo@empresa.com',
    });

    expect(userIdentitiesRepository.findByProviderAccount).toHaveBeenCalledWith(
      AuthProvider.GOOGLE,
      'google-sub-123'
    );
    expect(userIdentitiesRepository.updateProviderEmail).toHaveBeenCalledWith(
      'identity-1',
      'maria.novo@empresa.com'
    );
    expect(
      usersRepository.findByEmailWithActiveOrganizations
    ).not.toHaveBeenCalled();
    expect(authService.createSessionForUser).toHaveBeenCalledWith(existingUser);
    expect(result).toEqual(sessionResponse);
  });

  it('blocks login for inactive user found by linked identity', async () => {
    userIdentitiesRepository.findByProviderAccount.mockResolvedValue({
      id: 'identity-1',
      userId: 'user-1',
      provider: AuthProvider.GOOGLE,
      providerAccountId: 'google-sub-123',
      providerEmail: 'maria@empresa.com',
      user: {
        id: 'user-1',
        email: 'maria@empresa.com',
        name: 'Maria Silva',
        password: null,
        isActive: false,
        isSystemAdmin: false,
        organizations: [],
      },
    });

    await expect(service.authenticate(baseIdentity)).rejects.toThrow(
      new UnauthorizedException('Usuário não encontrado ou inativo')
    );
    expect(authService.createSessionForUser).not.toHaveBeenCalled();
  });

  it('links new external identity to existing local account by normalized email while preserving password', async () => {
    const existingLocalUser = {
      id: 'user-1',
      email: 'maria@empresa.com',
      name: 'Maria Silva',
      password: '$2b$10$existingHashedPassword',
      isActive: true,
      isSystemAdmin: false,
      organizations: [],
    };
    userIdentitiesRepository.findByProviderAccount.mockResolvedValue(null);
    usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue(
      existingLocalUser
    );
    userIdentitiesRepository.create.mockResolvedValue({ id: 'identity-new' });

    const result = await service.authenticate(baseIdentity);

    expect(transactionManager.run).toHaveBeenCalledTimes(1);
    expect(
      usersRepository.findByEmailWithActiveOrganizations
    ).toHaveBeenCalledWith('maria@empresa.com', { __tx: true });
    expect(userIdentitiesRepository.create).toHaveBeenCalledWith(
      {
        userId: 'user-1',
        provider: AuthProvider.GOOGLE,
        providerAccountId: 'google-sub-123',
        providerEmail: 'maria@empresa.com',
      },
      { __tx: true }
    );
    expect(usersRepository.create).not.toHaveBeenCalled();
    expect(existingLocalUser.password).toBe('$2b$10$existingHashedPassword');
    expect(authService.createSessionForUser).toHaveBeenCalledWith(
      existingLocalUser
    );
    expect(result).toEqual(sessionResponse);
  });

  it('blocks linking when existing account matched by email is inactive', async () => {
    userIdentitiesRepository.findByProviderAccount.mockResolvedValue(null);
    usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue({
      id: 'user-inactive',
      email: 'maria@empresa.com',
      name: 'Maria Silva',
      password: 'hashed-password',
      isActive: false,
      isSystemAdmin: false,
      organizations: [],
    });

    await expect(service.authenticate(baseIdentity)).rejects.toThrow(
      new UnauthorizedException('Usuário não encontrado ou inativo')
    );
    expect(userIdentitiesRepository.create).not.toHaveBeenCalled();
    expect(authService.createSessionForUser).not.toHaveBeenCalled();
  });

  it('atomically provisions new user and external identity when email is brand new', async () => {
    userIdentitiesRepository.findByProviderAccount.mockResolvedValue(null);
    usersRepository.findByEmailWithActiveOrganizations.mockResolvedValue(null);
    usersRepository.create.mockResolvedValue({
      id: 'user-new',
      email: 'novo@empresa.com',
      name: 'novo',
      isActive: true,
      isSystemAdmin: false,
      lastLoginAt: null,
      createdAt: new Date('2026-12-18T12:00:00.000Z'),
      updatedAt: new Date('2026-12-18T12:00:00.000Z'),
    });
    userIdentitiesRepository.create.mockResolvedValue({ id: 'identity-new' });

    const result = await service.authenticate({
      ...baseIdentity,
      email: '  Novo@Empresa.com ',
      name: '   ',
    });

    expect(transactionManager.run).toHaveBeenCalledTimes(1);
    expect(usersRepository.create).toHaveBeenCalledWith(
      {
        email: 'novo@empresa.com',
        name: 'novo',
        password: null,
        isActive: true,
        isSystemAdmin: false,
      },
      { __tx: true }
    );
    expect(userIdentitiesRepository.create).toHaveBeenCalledWith(
      {
        userId: 'user-new',
        provider: AuthProvider.GOOGLE,
        providerAccountId: 'google-sub-123',
        providerEmail: 'novo@empresa.com',
      },
      { __tx: true }
    );
    expect(authService.createSessionForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'user-new',
        email: 'novo@empresa.com',
        password: null,
        organizations: [],
      })
    );
    expect(result).toEqual(sessionResponse);
  });

  it('recovers gracefully from concurrent unique-constraint race condition', async () => {
    const existingUser = {
      id: 'user-race',
      email: 'maria@empresa.com',
      name: 'Maria Silva',
      password: null,
      isActive: true,
      isSystemAdmin: false,
      organizations: [],
    };
    userIdentitiesRepository.findByProviderAccount
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'identity-race',
        userId: 'user-race',
        provider: AuthProvider.GOOGLE,
        providerAccountId: 'google-sub-123',
        providerEmail: 'maria@empresa.com',
        user: existingUser,
      });
    transactionManager.run.mockRejectedValueOnce(
      new ConflictException('Identidade externa já existe')
    );

    const result = await service.authenticate(baseIdentity);

    expect(authService.createSessionForUser).toHaveBeenCalledWith(existingUser);
    expect(result).toEqual(sessionResponse);
  });
});
