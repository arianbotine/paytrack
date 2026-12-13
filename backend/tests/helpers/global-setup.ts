import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { applyE2EEnvDefaults, buildDatabaseUrl } from './e2e-env';
import globalTeardown from './global-teardown';

export interface E2EGlobalState {
  container?: StartedPostgreSqlContainer;
  adminDatabaseUrl: string;
  templateDatabase: string;
  usingExternalDatabase: boolean;
}

declare global {
  // eslint-disable-next-line no-var
  var __PAYTRACK_E2E_GLOBAL_STATE__: E2EGlobalState | undefined;
}

const BACKEND_ROOT = resolve(__dirname, '../..');
const POSTGRES_IMAGE = 'postgres:16-alpine';
const MAINTENANCE_DATABASE = 'postgres';

function resolvePrismaCliPath(): string {
  return require.resolve('prisma/build/index.js', { paths: [BACKEND_ROOT] });
}

function ensurePrismaClientGenerated(): void {
  const generatedClientEntry = resolve(
    BACKEND_ROOT,
    'src/generated/prisma/client.ts'
  );

  if (existsSync(generatedClientEntry)) {
    return;
  }

  execFileSync(process.execPath, [resolvePrismaCliPath(), 'generate'], {
    cwd: BACKEND_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
    },
  });
}

function runPrismaMigrateDeploy(templateDatabaseUrl: string): void {
  try {
    execFileSync(
      process.execPath,
      [resolvePrismaCliPath(), 'migrate', 'deploy'],
      {
        cwd: BACKEND_ROOT,
        stdio: 'pipe',
        encoding: 'utf-8',
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URL: templateDatabaseUrl,
          DIRECT_DATABASE_URL: templateDatabaseUrl,
        },
      }
    );
  } catch (error) {
    const execError = error as {
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    const details = [execError.stdout, execError.stderr, execError.message]
      .filter(Boolean)
      .join('\n');

    throw new Error(
      `Falha ao aplicar migrações Prisma no banco template E2E:\n${details}`
    );
  }
}

async function startEphemeralPostgresContainer(): Promise<StartedPostgreSqlContainer> {
  try {
    return await new PostgreSqlContainer(POSTGRES_IMAGE)
      .withDatabase(MAINTENANCE_DATABASE)
      .withUsername('postgres')
      .withPassword('postgres')
      .withTmpFs({ '/var/lib/postgresql/data': 'rw' })
      .withCommand([
        'postgres',
        '-c',
        'fsync=off',
        '-c',
        'synchronous_commit=off',
        '-c',
        'full_page_writes=off',
      ])
      .start();
  } catch (error) {
    const originalMessage =
      error instanceof Error ? error.message : String(error);

    throw new Error(
      'Não foi possível iniciar o container PostgreSQL efêmero para os testes E2E. ' +
        'Verifique se o Docker daemon está instalado e em execução, ou defina ' +
        'E2E_EXTERNAL_DATABASE_URL apontando para uma instância PostgreSQL dedicada para testes.\n' +
        `Detalhe original: ${originalMessage}`
    );
  }
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  applyE2EEnvDefaults();
  ensurePrismaClientGenerated();

  const {
    createEmptyDatabase,
    dropDatabaseForce,
    terminateDatabaseConnections,
  } = await import('./e2e-database.helper');

  const externalDatabaseUrl = process.env.E2E_EXTERNAL_DATABASE_URL?.trim();
  const usingExternalDatabase = Boolean(externalDatabaseUrl);

  let container: StartedPostgreSqlContainer | undefined;
  let adminDatabaseUrl: string;

  if (externalDatabaseUrl) {
    adminDatabaseUrl = buildDatabaseUrl(
      externalDatabaseUrl,
      MAINTENANCE_DATABASE
    );
  } else {
    container = await startEphemeralPostgresContainer();
    adminDatabaseUrl = buildDatabaseUrl(
      container.getConnectionUri(),
      MAINTENANCE_DATABASE
    );
  }

  const templateDatabase = `paytrack_e2e_template_${randomUUID()
    .replaceAll('-', '')
    .slice(0, 12)}`;
  const templateDatabaseUrl = buildDatabaseUrl(
    adminDatabaseUrl,
    templateDatabase
  );
  let templateCreated = false;

  try {
    await createEmptyDatabase(adminDatabaseUrl, templateDatabase);
    templateCreated = true;

    runPrismaMigrateDeploy(templateDatabaseUrl);

    await terminateDatabaseConnections(adminDatabaseUrl, templateDatabase);
  } catch (error) {
    if (container) {
      await container.stop().catch(() => undefined);
    } else if (templateCreated) {
      await dropDatabaseForce(adminDatabaseUrl, templateDatabase).catch(
        () => undefined
      );
    }

    throw error;
  }

  process.env.E2E_ADMIN_DATABASE_URL = adminDatabaseUrl;
  process.env.E2E_TEMPLATE_DATABASE = templateDatabase;
  process.env.DATABASE_URL = adminDatabaseUrl;
  process.env.DIRECT_DATABASE_URL = adminDatabaseUrl;

  globalThis.__PAYTRACK_E2E_GLOBAL_STATE__ = {
    container,
    adminDatabaseUrl,
    templateDatabase,
    usingExternalDatabase,
  };

  return async () => {
    await globalTeardown();
  };
}
