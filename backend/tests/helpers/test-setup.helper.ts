import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { PrismaService } from '../../src/infrastructure/database/prisma.service';
import { randomUUID } from 'node:crypto';
import { buildDatabaseUrl } from './e2e-env';
import {
  createDatabaseFromTemplate,
  dropDatabaseForce,
} from './e2e-database.helper';

/**
 * Contexto de teste E2E com banco de dados isolado por contexto.
 */
export interface E2ETestContext {
  app: INestApplication;
  prisma: PrismaService;
  testSchema: string;
}

interface EnvSnapshot {
  databaseUrl: string | undefined;
  directDatabaseUrl: string | undefined;
  adminDatabaseUrl: string;
}

const activeContextSnapshots = new Map<string, EnvSnapshot>();

function restoreDatabaseEnv(snapshot?: EnvSnapshot): void {
  if (!snapshot) {
    return;
  }

  if (snapshot.databaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = snapshot.databaseUrl;
  }

  if (snapshot.directDatabaseUrl === undefined) {
    delete process.env.DIRECT_DATABASE_URL;
  } else {
    process.env.DIRECT_DATABASE_URL = snapshot.directDatabaseUrl;
  }
}

/**
 * Inicializa ambiente de teste E2E clonando um banco de dados isolado
 * a partir do banco template previamente migrado pelo globalSetup.
 */
export async function setupE2ETest(): Promise<E2ETestContext> {
  const adminDatabaseUrl = process.env.E2E_ADMIN_DATABASE_URL;
  const templateDatabase = process.env.E2E_TEMPLATE_DATABASE;

  if (!adminDatabaseUrl || !templateDatabase) {
    throw new Error(
      'Runtime E2E não inicializado (E2E_ADMIN_DATABASE_URL/E2E_TEMPLATE_DATABASE ausentes). ' +
        'Execute os testes via `npm run test:e2e` com `vitest.e2e.config.ts`.'
    );
  }

  const testSchema = `e2e_${randomUUID().replaceAll('-', '_')}`;
  const snapshot: EnvSnapshot = {
    databaseUrl: process.env.DATABASE_URL,
    directDatabaseUrl: process.env.DIRECT_DATABASE_URL,
    adminDatabaseUrl,
  };

  let app: INestApplication | undefined;
  let prisma: PrismaService | undefined;
  let databaseCreated = false;

  try {
    await createDatabaseFromTemplate(
      adminDatabaseUrl,
      testSchema,
      templateDatabase
    );
    databaseCreated = true;

    const testDatabaseUrl = buildDatabaseUrl(adminDatabaseUrl, testSchema);
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.DIRECT_DATABASE_URL = testDatabaseUrl;

    const { AppModule } = await import('../../src/app.module');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    prisma = moduleFixture.get<PrismaService>(PrismaService);

    const httpInstance = app.getHttpAdapter().getInstance();
    httpInstance.disable('x-powered-by');
    app.use(helmet());
    app.use(cookieParser());

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      })
    );
    app.setGlobalPrefix('api');

    await app.init();

    activeContextSnapshots.set(testSchema, snapshot);

    return {
      app,
      prisma,
      testSchema,
    };
  } catch (error) {
    if (prisma) {
      await prisma.$disconnect().catch(() => undefined);
    }

    if (app) {
      await app.close().catch(() => undefined);
    }

    restoreDatabaseEnv(snapshot);

    if (databaseCreated) {
      await dropDatabaseForce(adminDatabaseUrl, testSchema).catch(
        () => undefined
      );
    }

    throw error;
  }
}

/**
 * Encerra o contexto de teste E2E fechando conexões, removendo o banco isolado
 * e restaurando as variáveis de ambiente anteriores.
 */
export async function teardownE2ETest(
  context: Partial<E2ETestContext>
): Promise<void> {
  const { app, prisma, testSchema } = context;
  const snapshot = testSchema
    ? activeContextSnapshots.get(testSchema)
    : undefined;

  if (testSchema) {
    activeContextSnapshots.delete(testSchema);
  }

  const adminDatabaseUrl =
    snapshot?.adminDatabaseUrl || process.env.E2E_ADMIN_DATABASE_URL;

  try {
    if (prisma) {
      await prisma.$disconnect().catch(() => undefined);
    }

    if (app) {
      await app.close().catch(() => undefined);
    }
  } finally {
    try {
      if (testSchema && adminDatabaseUrl) {
        await dropDatabaseForce(adminDatabaseUrl, testSchema);
      }
    } finally {
      restoreDatabaseEnv(snapshot);
    }
  }
}
