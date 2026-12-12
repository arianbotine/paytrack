import { PrismaClient } from '@prisma/client';
import { prismaAdapter } from 'better-auth/adapters/prisma';

const betterAuthPrismaClient = new PrismaClient();

export interface BetterAuthUserPayload {
  email: string;
  name: string;
}

/**
 * Cria o adaptador Prisma do `better-auth` encapsulado na camada de infraestrutura de banco.
 */
export function createBetterAuthPrismaAdapter() {
  return prismaAdapter(betterAuthPrismaClient, {
    provider: 'postgresql',
  });
}

/**
 * Sincroniza um usuário criado pelo `better-auth` (`ba_user`) com a tabela `users` da aplicação.
 */
export async function syncBetterAuthUserToApp(
  baUser: BetterAuthUserPayload
): Promise<void> {
  const existingUser = await betterAuthPrismaClient.user.findUnique({
    where: { email: baUser.email },
  });

  if (!existingUser) {
    await betterAuthPrismaClient.user.create({
      data: {
        email: baUser.email,
        name: baUser.name,
        isSystemAdmin: false,
        isActive: true,
      },
    });
  }
}
