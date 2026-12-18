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
import helmet from 'helmet';
import { AppModule } from './app.module';
import { PerformanceInterceptor } from './shared/interceptors/performance.interceptor';
import { TimeoutMiddleware } from './shared/middleware/timeout.middleware';
import { buildCorsOptions, logInfo, logError } from './shared/utils';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });

  const httpInstance = app.getHttpAdapter().getInstance();
  httpInstance.set('trust proxy', 1);
  httpInstance.disable('x-powered-by');

  app.use(helmet());

  // Enable graceful shutdown hooks for Prisma
  app.enableShutdownHooks();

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

  app.enableCors(
    buildCorsOptions(isProduction, process.env.CORS_ORIGINS, () => {
      logError(
        'CORS_ORIGINS não configurada em produção; aplicando política fail-closed (origin: false)',
        undefined,
        'Bootstrap'
      );
    })
  );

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

  const isSwaggerEnabled =
    !isProduction || process.env.ENABLE_SWAGGER === 'true';

  if (isSwaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('PayTrack API')
      .setDescription('API para sistema de contas a pagar e receber')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || process.env.API_PORT || 3000;
  await app.listen(port);
  logInfo(`PayTrack API running on port ${port}`, 'Bootstrap');
  if (isSwaggerEnabled) {
    logInfo(`Swagger docs available at /api/docs`, 'Bootstrap');
  }
}

bootstrap().catch(err => {
  logError('Failed to start application', err, 'Bootstrap');
  process.exit(1);
});
