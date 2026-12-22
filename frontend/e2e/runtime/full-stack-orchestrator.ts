import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { Client } from 'pg';
import {
  BACKEND_ROOT,
  E2E_PORTS,
  E2E_URLS,
  FRONTEND_ROOT,
  FULL_STACK_STATE_PATH,
  RUNTIME_STATE_DIR,
} from './constants.ts';
import { waitForHttpOk, writeJsonState } from './process-utils.ts';
import { seedE2EDatabase } from './seed.ts';

const E2E_BACKEND_ENV_DEFAULTS = {
  NODE_ENV: 'test',
  JWT_SECRET: 'paytrack-e2e-jwt-secret-deterministic-key',
  JWT_REFRESH_SECRET: 'paytrack-e2e-jwt-refresh-secret-deterministic-key',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  DATABASE_CONNECTION_LIMIT: '5',
  DATABASE_POOL_TIMEOUT: '30',
} as const;

let container: StartedPostgreSqlContainer | null = null;
let externalAdminUrl: string | null = null;
let externalTempDbName: string | null = null;
let backendProcess: ChildProcess | null = null;
let frontendProcess: ChildProcess | null = null;
let shuttingDown = false;

function buildDatabaseUrl(baseUrl: string, dbName: string): string {
  const parsed = new URL(baseUrl);
  parsed.pathname = `/${dbName}`;
  for (const param of [
    'schema',
    'connection_limit',
    'pool_timeout',
    'keepalives',
    'keepalives_idle',
    'keepalives_interval',
    'keepalives_count',
  ]) {
    parsed.searchParams.delete(param);
  }
  return parsed.toString();
}

async function provisionDatabase(): Promise<string> {
  const externalUrl = process.env.E2E_EXTERNAL_DATABASE_URL?.trim();
  if (externalUrl) {
    const dbName = `paytrack_fe_e2e_${Date.now()}`;
    const adminClient = new Client({ connectionString: externalUrl });
    await adminClient.connect();
    try {
      await adminClient.query(`CREATE DATABASE "${dbName}"`);
    } finally {
      await adminClient.end();
    }
    externalAdminUrl = externalUrl;
    externalTempDbName = dbName;
    return buildDatabaseUrl(externalUrl, dbName);
  }

  container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('paytrack_e2e')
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

  return container.getConnectionUri();
}

async function cleanup(): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  const stopChild = (child: ChildProcess | null): Promise<void> =>
    new Promise(resolve => {
      if (!child || child.killed || child.exitCode !== null) {
        resolve();
        return;
      }
      const timer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve();
      }, 5000);
      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
      try {
        child.kill('SIGTERM');
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });

  await Promise.all([stopChild(frontendProcess), stopChild(backendProcess)]);

  if (container) {
    try {
      await container.stop();
    } catch {
      // ignore stop errors
    }
    container = null;
  }

  if (externalAdminUrl && externalTempDbName) {
    const adminClient = new Client({ connectionString: externalAdminUrl });
    try {
      await adminClient.connect();
      await adminClient.query(
        `
        SELECT pg_terminate_backend(pid)
        FROM pg_stat_activity
        WHERE datname = $1 AND pid <> pg_backend_pid()
        `,
        [externalTempDbName]
      );
      await adminClient.query(
        `DROP DATABASE IF EXISTS "${externalTempDbName}"`
      );
    } catch {
      // ignore drop errors
    } finally {
      await adminClient.end();
    }
  }
}

async function main(): Promise<void> {
  fs.mkdirSync(RUNTIME_STATE_DIR, { recursive: true });

  const databaseUrl = await provisionDatabase();

  const prismaCli = path.resolve(
    BACKEND_ROOT,
    'node_modules/prisma/build/index.js'
  );
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: BACKEND_ROOT,
    env: {
      ...process.env,
      ...E2E_BACKEND_ENV_DEFAULTS,
      DATABASE_URL: databaseUrl,
    },
    stdio: 'inherit',
  });

  await seedE2EDatabase(databaseUrl);

  const backendDistMain = path.resolve(BACKEND_ROOT, 'dist/main.js');
  if (!fs.existsSync(backendDistMain)) {
    const nestCli = path.resolve(
      BACKEND_ROOT,
      'node_modules/@nestjs/cli/bin/nest.js'
    );
    execFileSync(process.execPath, [nestCli, 'build'], {
      cwd: BACKEND_ROOT,
      env: process.env,
      stdio: 'inherit',
    });
  }

  const backendLogFd = fs.openSync(
    path.resolve(RUNTIME_STATE_DIR, 'full-stack-backend.log'),
    'w'
  );
  backendProcess = spawn(process.execPath, ['dist/main.js'], {
    cwd: BACKEND_ROOT,
    env: {
      ...process.env,
      ...E2E_BACKEND_ENV_DEFAULTS,
      PORT: String(E2E_PORTS.backend),
      DATABASE_URL: databaseUrl,
    },
    stdio: ['ignore', backendLogFd, backendLogFd],
  });

  await waitForHttpOk(E2E_URLS.backendHealth, 60_000);

  const frontendLogFd = fs.openSync(
    path.resolve(RUNTIME_STATE_DIR, 'full-stack-vite.log'),
    'w'
  );
  const viteCli = path.resolve(FRONTEND_ROOT, 'node_modules/vite/bin/vite.js');
  frontendProcess = spawn(
    process.execPath,
    [
      viteCli,
      '--host',
      '127.0.0.1',
      '--port',
      String(E2E_PORTS.frontendFullStack),
      '--strictPort',
      '--bypass-lock',
    ],
    {
      cwd: FRONTEND_ROOT,
      env: {
        ...process.env,
        VITE_API_URL: E2E_URLS.backend,
      },
      stdio: ['ignore', frontendLogFd, frontendLogFd],
    }
  );

  await waitForHttpOk(E2E_URLS.frontendFullStack, 30_000);

  writeJsonState(FULL_STACK_STATE_PATH, {
    pid: process.pid,
    ready: true,
    backendUrl: E2E_URLS.backend,
    frontendUrl: E2E_URLS.frontendFullStack,
  });

  const handleSignal = async () => {
    await cleanup();
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void handleSignal();
  });
  process.on('SIGINT', () => {
    void handleSignal();
  });
}

main().catch(async error => {
  console.error('[E2E Full-Stack Orchestrator] Fatal error:', error);
  await cleanup();
  process.exit(1);
});
