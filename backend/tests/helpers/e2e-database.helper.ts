import { Client } from 'pg';
import { assertValidDatabaseIdentifier } from './e2e-env';

async function withAdminClient<T>(
  adminDatabaseUrl: string,
  operation: (client: Client) => Promise<T>
): Promise<T> {
  const client = new Client({
    connectionString: adminDatabaseUrl,
  });

  try {
    await client.connect();
    return await operation(client);
  } finally {
    await client.end().catch(() => undefined);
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

  await withAdminClient(adminDatabaseUrl, async client => {
    await client.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1
         AND pid <> pg_backend_pid()`,
      [databaseName]
    );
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

  await withAdminClient(adminDatabaseUrl, async client => {
    await client.query(`CREATE DATABASE "${databaseName}"`);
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

  await withAdminClient(adminDatabaseUrl, async client => {
    await client.query(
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

  await withAdminClient(adminDatabaseUrl, async client => {
    await client.query(
      `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`
    );
  });
}
