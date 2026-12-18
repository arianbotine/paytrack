import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export function parseCorsOrigins(rawOrigins?: string): string[] {
  if (!rawOrigins) {
    return [];
  }

  return rawOrigins
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
}

export function buildCorsOptions(
  isProduction: boolean,
  rawOrigins?: string,
  onMissingProductionOrigins?: () => void
): CorsOptions {
  const allowedHeaders = [
    'Content-Type',
    'Authorization',
    'Cookie',
    'idempotency-key',
    'X-Silent-Request',
    'X-Health-Check',
    'x-health-check',
  ];

  if (isProduction) {
    const origins = parseCorsOrigins(rawOrigins);
    if (origins.length === 0) {
      onMissingProductionOrigins?.();
    }

    return {
      origin: origins.length > 0 ? origins : false,
      methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
      credentials: true,
      allowedHeaders,
      exposedHeaders: ['Set-Cookie'],
    };
  }

  return {
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders,
    exposedHeaders: ['Set-Cookie'],
  };
}
