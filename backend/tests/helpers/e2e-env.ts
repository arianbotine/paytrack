const STRIPPED_DB_QUERY_PARAMS = [
  'schema',
  'connection_limit',
  'pool_timeout',
  'keepalives',
  'keepalives_idle',
  'keepalives_interval',
  'keepalives_count',
] as const;

export const E2E_ENV_DEFAULTS = {
  JWT_SECRET: 'paytrack-e2e-jwt-secret-deterministic-key',
  JWT_REFRESH_SECRET: 'paytrack-e2e-jwt-refresh-secret-deterministic-key',
  JWT_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  DATABASE_CONNECTION_LIMIT: '5',
  DATABASE_POOL_TIMEOUT: '30',
  AI_SERVICE_URL: 'http://127.0.0.1:8001',
  AI_SERVICE_API_KEY: 'paytrack-e2e-ai-service-key',
} as const;

export const DATABASE_IDENTIFIER_PATTERN = /^[a-z0-9_]+$/;

/**
 * Valida se o identificador de banco PostgreSQL contém apenas caracteres seguros.
 */
export function assertValidDatabaseIdentifier(databaseName: string): void {
  if (!DATABASE_IDENTIFIER_PATTERN.test(databaseName)) {
    throw new Error(
      `Identificador de banco inválido para E2E: "${databaseName}". Esperado padrão /^[a-z0-9_]+$/.`
    );
  }
}

/**
 * Aplica o ambiente determinístico de testes E2E, forçando NODE_ENV='test'
 * e preenchendo defaults seguros para variáveis não definidas.
 */
export function applyE2EEnvDefaults(): void {
  process.env.NODE_ENV = 'test';

  for (const [key, defaultValue] of Object.entries(E2E_ENV_DEFAULTS)) {
    if (!process.env[key]) {
      process.env[key] = defaultValue;
    }
  }
}

/**
 * Deriva uma URL de conexão PostgreSQL para um banco específico a partir de uma URL base,
 * removendo parâmetros de pool/keepalive/schema que causariam acúmulo ou conflito.
 */
export function buildDatabaseUrl(
  baseDatabaseUrl: string,
  databaseName: string
): string {
  assertValidDatabaseIdentifier(databaseName);

  const parsedUrl = new URL(baseDatabaseUrl);
  parsedUrl.pathname = `/${databaseName}`;

  for (const param of STRIPPED_DB_QUERY_PARAMS) {
    parsedUrl.searchParams.delete(param);
  }

  return parsedUrl.toString();
}

// Executado automaticamente quando carregado via setupFiles do Jest
applyE2EEnvDefaults();

