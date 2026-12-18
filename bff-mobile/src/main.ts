import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  app.setGlobalPrefix('bff');

  // CORS configuration for mobile
  const corsOrigins = process.env.CORS_ORIGINS;
  const origin: (string | RegExp)[] = corsOrigins
    ? corsOrigins.split(',').map(o => o.trim())
    : [
        'http://localhost:8081', // Expo web
        'http://localhost:19006', // Expo web alt
        /^exp:\/\//, // Expo Go
        /^http:\/\/192\.168\.\d+\.\d+/, // Local network (Expo on device)
      ];

  app.enableCors({ origin, credentials: true });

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

  const isSwaggerEnabled =
    process.env.NODE_ENV !== 'production' ||
    process.env.ENABLE_SWAGGER === 'true';

  if (isSwaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('PayTrack BFF Mobile')
      .setDescription(
        'BFF (Backend for Frontend) para o aplicativo móvel PayTrack.\n\n' +
          '**Como autenticar:** faça login em `POST /bff/auth/login`, copie o `accessToken` retornado e clique em **Authorize** (cadeado) inserindo apenas o token — sem o prefixo "Bearer".'
      )
      .setVersion('1.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'JWT'
      )
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('bff/docs', app, document);
  }

  const port = process.env.PORT || process.env.BFF_PORT || 3001;
  await app.listen(port);

  const url = await app.getUrl();
  console.log(`🚀 BFF Mobile running on ${url}/bff`);
  if (isSwaggerEnabled) {
    console.log(`📚 Swagger docs available at ${url}/bff/docs`);
  }
}
bootstrap().catch(err => {
  console.error('Erro ao iniciar BFF Mobile:', err);
  process.exit(1);
});
