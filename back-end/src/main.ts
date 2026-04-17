import { AppConfigService } from '@config/config.service';
import { AppLoggerService } from '@logger/logger.service';
import { RedisIoAdapter } from '@modules/gateway/adapters/redis-io.adapter';
import { Logger, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const config = app.get(AppConfigService);
  const logger = app.get(AppLoggerService);
  app.useLogger(logger);

  // Guard : credentials MinIO par défaut interdits en production
  if (config.isProduction && config.minio.accessKey === 'minioadmin') {
    Logger.error(
      'MINIO_ACCESS_KEY is set to the default value "minioadmin". This is a critical security risk in production. Aborting.',
      'Bootstrap',
    );
    process.exit(1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // unsafe-inline is only allowed for Swagger UI (dev/staging) — never in production
          scriptSrc: config.swaggerEnabled ? ["'self'", "'unsafe-inline'"] : ["'self'"],
          styleSrc: config.swaggerEnabled ? ["'self'", "'unsafe-inline'"] : ["'self'"],
          imgSrc: config.swaggerEnabled ? ["'self'", 'data:', 'validator.swagger.io'] : ["'self'"],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameSrc: ["'none'"],
          upgradeInsecureRequests: config.isProduction ? [] : null,
        },
      },
      hsts: config.isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
    }),
  );
  app.enableCors({
    origin: config.allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id'],
  });

  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  app.setGlobalPrefix(config.apiPrefix);
  app.enableVersioning({ type: VersioningType.URI });

  if (config.swaggerEnabled) {
    Logger.warn('Swagger UI is enabled — ensure this is not a production environment', 'Bootstrap');

    const swaggerConfig = new DocumentBuilder()
      .setTitle('API Documentation')
      .setDescription('NestJS API Documentation')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();

  const port = config.port;
  await app.listen(port);

  Logger.log(`Application running on port ${port}`, 'Bootstrap');
  Logger.log(`WebSocket server running on port ${port}`, 'Bootstrap');
  if (config.swaggerEnabled) {
    Logger.log(`Swagger available at http://localhost:${port}/api/docs`, 'Bootstrap');
  }
}

bootstrap();
