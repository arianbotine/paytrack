export interface ModuleLoaderOptions {
  maxRetries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

export class ChunkLoadTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Tempo limite excedido ao carregar módulo da rota (${timeoutMs}ms).`);
    this.name = 'ChunkLoadTimeoutError';
  }
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
];

/**
 * Identifica falhas típicas de carregamento de chunks dinâmicos (instabilidade de rede,
 * timeout ou assets antigos após novo deploy).
 */
export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof ChunkLoadTimeoutError) {
    return true;
  }
  if (!(error instanceof Error)) {
    return false;
  }
  if (error.name === 'ChunkLoadError') {
    return true;
  }
  return CHUNK_ERROR_PATTERNS.some(pattern => pattern.test(error.message));
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  if (timeoutMs <= 0) {
    return promise;
  }

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new ChunkLoadTimeoutError(timeoutMs));
    }, timeoutMs);

    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

export interface ResilientModuleLoader<T> {
  load: () => Promise<T>;
  preload: () => Promise<T | undefined>;
  isLoaded: () => boolean;
}

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 400;
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Cria um carregador de módulo dinâmico com deduplicação em voo, timeout por tentativa
 * e retentativas automáticas com backoff, evitando cache permanente de promessas rejeitadas.
 */
export function createModuleLoader<T>(
  factory: () => Promise<T>,
  options: ModuleLoaderOptions = {}
): ResilientModuleLoader<T> {
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let resolvedModule: T | null = null;
  let inFlightPromise: Promise<T> | null = null;

  const executeWithRetry = async (): Promise<T> => {
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const mod = await withTimeout(factory(), timeoutMs);
        resolvedModule = mod;
        return mod;
      } catch (error) {
        lastError = error;
        if (attempt < maxRetries) {
          await wait(retryDelayMs * (attempt + 1));
        }
      }
    }

    throw lastError;
  };

  const load = (): Promise<T> => {
    if (resolvedModule !== null) {
      return Promise.resolve(resolvedModule);
    }

    if (inFlightPromise) {
      return inFlightPromise;
    }

    inFlightPromise = executeWithRetry().finally(() => {
      inFlightPromise = null;
    });

    return inFlightPromise;
  };

  const preload = (): Promise<T | undefined> => load().catch(() => undefined);

  return {
    load,
    preload,
    isLoaded: () => resolvedModule !== null,
  };
}
