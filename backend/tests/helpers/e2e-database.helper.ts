import { PrismaClient } from '@prisma/client';
import { assertValidDatabaseIdentifier } from './e2e-env';

function buildAdminConnectionUrl(adminDatabaseUrl: string): string {
  const parsedUrl = new URL(adminDatabaseUrl);
  parsedUrl.searchParams.set('connection_limit', '1');
  return parsedUrl.toString();
}

async function withAdminPrisma<T>(
  adminDatabaseUrl: string,
  operation: (prisma: PrismaClient) => Promise<T>
): Promise<T> {
  const adminPrisma = new PrismaClient({
    datasources: {
      db: {
        url: buildAdminConnectionUrl(adminDatabaseUrl),
      },
    },
    log: ['error'],
  });

  try {
    await adminPrisma.$connect();
    return await operation(adminPrisma);
  } finally {
    await adminPrisma.$disconnect();
  }
}

/**
 * Encerra todas as conexões ativas ou ociosas de um banco específico.
 */
export async function terminateDatabaseConnections(
  adminDatabaseUrl: string,
  databaseName: string
): Promise<void> {
  assertValidDatabaseIdentifier(databaseName);

  await withAdminPrisma(adminDatabaseUrl, async prisma => {
    await prisma.$executeRaw`
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = ${databaseName}
        AND pid <> pg_backend_pid()
    `;
  });
}

/**
 * Cria um banco de dados vazio na instância PostgreSQL administrativa.
 */
export async function createEmptyDatabase(
  adminDatabaseUrl: string,
  databaseName: string
): Promise<void> {
  assertValidDatabaseIdentifier(databaseName);

  await withAdminPrisma(adminDatabaseUrl, async prisma => {
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${databaseName}"`);
  });
}

/**
 * Cria um novo banco de dados clonando integralmente o banco template migrado.
 */
export async function createDatabaseFromTemplate(
  adminDatabaseUrl: string,
  databaseName: string,
  templateDatabaseName: string
): Promise<void> {
  assertValidDatabaseIdentifier(databaseName);
  assertValidDatabaseIdentifier(templateDatabaseName);

  await withAdminPrisma(adminDatabaseUrl, async prisma => {
    await prisma.$executeRawUnsafe(
      `CREATE DATABASE "${databaseName}" TEMPLATE "${templateDatabaseName}"`
    );
  });
}

/**
 * Remove um banco de dados encerrando automaticamente eventuais conexões (PostgreSQL 13+).
 */
export async function dropDatabaseForce(
  adminDatabaseUrl: string,
  databaseName: string
): Promise<void> {
  assertValidDatabaseIdentifier(databaseName);

  await withAdminPrisma(adminDatabaseUrl, async prisma => {
    await prisma.$executeRawUnsafe(
      `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`
    );
  });
}

