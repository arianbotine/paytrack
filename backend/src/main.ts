import './bootstrap-env';
import * as dns from 'dns';
// Força preferência por IPv4 em todas as resoluções DNS da aplicação.
// Necessário porque algumas infraestruturas (Railway, ambientes locais sem
// IPv6 roteável) retornam endereços IPv6 que resultam em ETIMEDOUT,
// enquanto os endereços IPv4 dos mesmos hosts funcionam corretamente.
dns.setDefaultResultOrder('ipv4first');

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { socialAuthMiddleware } from './modules/auth/social-auth.middleware';
import { PerformanceInterceptor } from './shared/interceptors/performance.interceptor';
import { TimeoutMiddleware } from './shared/middleware/timeout.middleware';
import { logInfo, logError } from './shared/utils';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });

  // Enable graceful shutdown hooks for Prisma
  app.enableShutdownHooks();

  // Montar better-auth ANTES dos body parsers para que o handler
  // possa ler o corpo bruto das requisições OAuth.
  app.use(socialAuthMiddleware);

  // Body size limits (before other middleware)
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));

  // Timeout middleware
  app.use(new TimeoutMiddleware().use.bind(new TimeoutMiddleware()));

  // Cookie parser middleware
  app.use(cookieParser());

  // Global performance interceptor
  app.useGlobalInterceptors(new PerformanceInterceptor());

  const isProduction = process.env.NODE_ENV === 'production';
  const frontendUrl = process.env.CORS_ORIGINS;

  if (isProduction && frontendUrl) {
    // Em produção: usa apenas a URL específica do frontend
    app.enableCors({
      origin: frontendUrl,
      methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Cookie',
        'idempotency-key',
        'X-Silent-Request',
        'X-Health-Check',
        'x-health-check',
      ],
      exposedHeaders: ['Set-Cookie'],
    });
  } else {
    // Em desenvolvimento: libera CORS completamente
    app.enableCors({
      origin: true, // Permite qualquer origem
      methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Cookie',
        'idempotency-key',
        'X-Silent-Request',
        'X-Health-Check',
        'x-health-check',
      ],
      exposedHeaders: ['Set-Cookie'],
    });
  }

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    })
  );

  // Global prefix
  app.setGlobalPrefix('api');

  // Swagger documentation
  const config = new DocumentBuilder()
    .setTitle('PayTrack API')
    .setDescription('API para sistema de contas a pagar e receber')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || process.env.API_PORT || 3000;
  await app.listen(port);
  logInfo(`PayTrack API running on port ${port}`, 'Bootstrap');
  logInfo(`Swagger docs available at /api/docs`, 'Bootstrap');
}

bootstrap().catch(err => {
  logError('Failed to start application', err, 'Bootstrap');
  process.exit(1);
});
