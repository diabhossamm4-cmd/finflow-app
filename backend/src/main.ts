import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ConfigService } from './config/config.service.js';
import { StructuredLogger } from './common/logger/structured-logger.service.js';
import { FinancialHttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { BigIntSerializerInterceptor } from './common/interceptors/bigint-serializer.interceptor.js';

export async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true
  });

  const logger = app.get(StructuredLogger);
  logger.setContext('Bootstrap');
  app.useLogger(logger);

  const configService = app.get(ConfigService);
  const port = configService.get('port') || 3000;

  // Global Middlewares & Interceptors
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: true }
    })
  );
  app.useGlobalFilters(new FinancialHttpExceptionFilter());
  app.useGlobalInterceptors(new BigIntSerializerInterceptor());

  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type, Accept, Authorization, Idempotency-Key'
  });

  // Swagger Documentation Setup
  const swaggerConfig = new DocumentBuilder()
    .setTitle('FinFlow Enterprise FinTech API')
    .setDescription(
      'FinFlow Multi-Currency Wallet & Money Transfer Platform API with Real PostgreSQL & Double-Entry Ledger.'
    )
    .setVersion('2.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter your JWT access token (Bearer <token>)',
        in: 'header'
      },
      'JWT'
    )
    .addTag('Auth', 'Authentication, session management, and user profile')
    .addTag('Wallet', 'Multi-currency balances and atomic deposits')
    .addTag('Exchange', 'Real-time FX rates, 60s quotes, and currency conversion')
    .addTag('Transfer', 'Idempotent money transfers with PIN authorization')
    .addTag('Beneficiary', 'Recipient management for transfers')
    .addTag('KYC', 'Tier limits and simulated identity verification')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'FinFlow API Docs',
    swaggerOptions: {
      persistAuthorization: true
    }
  });
  SwaggerModule.setup('docs', app, document);

  await app.listen(port);
  console.log(`\n======================================================`);
  console.log(`🚀 FinFlow NestJS Backend is running on port ${port}`);
  console.log(`📖 Swagger UI available at: http://localhost:${port}/api/docs`);
  console.log(`🔗 API Base: http://localhost:${port}/api`);
  console.log(`======================================================\n`);
  logger.log(`FinFlow NestJS Production Backend running on port ${port} (Swagger: /api/docs)`);
}

// Auto-run if executed directly
bootstrap();
