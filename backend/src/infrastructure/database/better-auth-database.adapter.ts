import { prismaAdapter } from 'better-auth/adapters/prisma';
import { Pool } from 'pg';
import { PrismaClient } from './prisma-client';
import { createPrismaAdapter, getSharedPool } from './prisma-adapter.factory';

let cachedClient: PrismaClient | null = null;
let cachedPool: Pool | null = null;

function getBetterAuthPrismaClient(): PrismaClient {
  const activePool = getSharedPool();

  if (cachedClient && cachedPool === activePool) {
    return cachedClient;
  }

  cachedClient = new PrismaClient({
    adapter: createPrismaAdapter(),
  });
  cachedPool = activePool;

  return cachedClient;
}

function createLazyPrismaClientProxy(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      if (prop === 'then') {
        return undefined;
      }

      if (prop === '_runtimeDataModel' && !cachedClient) {
        return undefined;
      }

      const client = getBetterAuthPrismaClient();
      const value = Reflect.get(client, prop, client);
      return typeof value === 'function' ? value.bind(client) : value;
    },
  });
}

export interface BetterAuthUserPayload {
  email: string;
  name: string;
}

/**
 * Cria o adaptador Prisma do `better-auth` reutilizando sob demanda o pool
 * `pg.Pool` compartilhado da camada de infraestrutura de banco.
 */
export function createBetterAuthPrismaAdapter() {
  return prismaAdapter(createLazyPrismaClientProxy(), {
    provider: 'postgresql',
  });
}

/**
 * Sincroniza um usuário criado pelo `better-auth` (`ba_user`) com a tabela `users` da aplicação.
 */
export async function syncBetterAuthUserToApp(
  baUser: BetterAuthUserPayload
): Promise<void> {
  const client = getBetterAuthPrismaClient();

  const existingUser = await client.user.findUnique({
    where: { email: baUser.email },
  });

  if (!existingUser) {
    await client.user.create({
      data: {
        email: baUser.email,
        name: baUser.name,
        isSystemAdmin: false,
        isActive: true,
      },
    });
  }
}
