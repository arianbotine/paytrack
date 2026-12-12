import { Logger } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool, PoolConfig } from 'pg';

const DEFAULT_CONNECTION_LIMIT = 5;
const DEFAULT_POOL_TIMEOUT_SECONDS = 30;
const DEFAULT_IDLE_TIMEOUT_MS = 30_000;
const STRICT_SSL_MODES = new Set(['require', 'verify-ca', 'verify-full']);

const logger = new Logger('PrismaAdapterFactory');

let sharedPool: Pool | null = null;
let sharedPoolUrl: string | null = null;

function parsePositiveInt(
  rawValue: string | undefined,
  fallback: number
): number {
  if (!rawValue) {
    return fallback;
  }

  const parsed = Number.parseInt(rawValue, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseUrlSafely(connectionString: string): URL | null {
  try {
    return new URL(connectionString);
  } catch {
    return null;
  }
}

function extractSchemaFromUrl(connectionString: string): string | undefined {
  const schema = parseUrlSafely(connectionString)
    ?.searchParams.get('schema')
    ?.trim();
  return schema || undefined;
}

function resolveSslConfig(connectionString: string): PoolConfig['ssl'] {
  const sslMode = parseUrlSafely(connectionString)
    ?.searchParams.get('sslmode')
    ?.toLowerCase();

  if (sslMode === 'disable') {
    return undefined;
  }

  if (
    (sslMode && STRICT_SSL_MODES.has(sslMode)) ||
    process.env.DATABASE_SSL === 'true'
  ) {
    return { rejectUnauthorized: true };
  }

  return undefined;
}

/**
 * Monta a configuração do `pg.Pool` ajustada para infraestrutura com memória limitada
 * e banco de dados com scale-to-zero (Render Free + Neon Free).
 */
export function buildPoolConfig(connectionString: string): PoolConfig {
  const max = parsePositiveInt(
    process.env.DATABASE_CONNECTION_LIMIT,
    DEFAULT_CONNECTION_LIMIT
  );
  const connectionTimeoutSeconds = parsePositiveInt(
    process.env.DATABASE_POOL_TIMEOUT,
    DEFAULT_POOL_TIMEOUT_SECONDS
  );
  const ssl = resolveSslConfig(connectionString);

  return {
    connectionString,
    max,
    idleTimeoutMillis: DEFAULT_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: connectionTimeoutSeconds * 1000,
    ...(ssl ? { ssl } : {}),
  };
}

function resolveDatabaseUrl(connectionString?: string): string {
  const resolved = connectionString?.trim() || process.env.DATABASE_URL?.trim();

  if (!resolved) {
    throw new Error(
      'DATABASE_URL não configurada para inicialização do pool PostgreSQL'
    );
  }

  return resolved;
}

/**
 * Retorna o `pg.Pool` singleton compartilhado para a `DATABASE_URL` ativa.
 *
 * Quando a URL ativa muda (por exemplo, entre contextos sequenciais E2E), encerra
 * o pool anterior e inicializa um novo vinculado à URL atual.
 */
export function getSharedPool(connectionString?: string): Pool {
  const targetUrl = resolveDatabaseUrl(connectionString);

  if (sharedPool && sharedPoolUrl === targetUrl) {
    return sharedPool;
  }

  if (sharedPool) {
    const previousPool = sharedPool;
    sharedPool = null;
    sharedPoolUrl = null;
    void previousPool.end().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      logger.warn(`Falha ao encerrar pool PostgreSQL anterior: ${message}`);
    });
  }

  const config = buildPoolConfig(targetUrl);
  const pool = new Pool(config);

  pool.on('error', (err: Error) => {
    logger.warn(
      `Erro em conexão ociosa do pool PostgreSQL (processo mantido ativo): ${err.message}`
    );
  });

  sharedPool = pool;
  sharedPoolUrl = targetUrl;

  logger.log(
    `Pool PostgreSQL compartilhado configurado: max=${config.max}, idleTimeoutMillis=${config.idleTimeoutMillis}, connectionTimeoutMillis=${config.connectionTimeoutMillis}`
  );

  return pool;
}

/**
 * Cria um driver adapter `@prisma/adapter-pg` utilizando o pool `pg.Pool` compartilhado.
 */
export function createPrismaAdapter(connectionString?: string): PrismaPg {
  const targetUrl = resolveDatabaseUrl(connectionString);
  const pool = getSharedPool(targetUrl);
  const schema = extractSchemaFromUrl(targetUrl);

  return new PrismaPg(pool, schema ? { schema } : undefined);
}

/**
 * Encerra de forma graciosa o `pg.Pool` compartilhado ativo e limpa a referência singleton.
 */
export async function closeSharedPool(): Promise<void> {
  if (!sharedPool) {
    return;
  }

  const poolToClose = sharedPool;
  sharedPool = null;
  sharedPoolUrl = null;

  await poolToClose.end();
}
