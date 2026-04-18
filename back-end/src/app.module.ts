import { AppCacheModule } from '@cache/cache.module';
import { GlobalExceptionFilter } from '@common/filters/http-exception.filter';
import { AbilitiesGuard } from '@common/guards/abilities.guard';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RolesGuard } from '@common/guards/roles.guard';
import { LoggingInterceptor } from '@common/interceptors/logging.interceptor';
import { TransformResponseInterceptor } from '@common/interceptors/transform-response.interceptor';
import { CorrelationIdMiddleware } from '@common/middleware/correlation-id.middleware';
import { TenantContextMiddleware } from '@common/middleware/tenant-context.middleware';
import { AppConfigModule } from '@config/config.module';
import { AppConfigService } from '@config/config.service';
import { PrismaModule } from '@database/prisma.module';
import { LoggerModule } from '@logger/logger.module';
import { AbilitiesModule } from '@modules/abilities/abilities.module';
import { AuthModule } from '@modules/auth/auth.module';
import { GatewayModule } from '@modules/gateway/gateway.module';
import { HealthModule } from '@modules/health/health.module';
import { MailModule } from '@modules/mail/mail.module';
import { QueueModule } from '@modules/queue/queue.module';
import { RolesModule } from '@modules/roles/roles.module';
import { StorageModule } from '@modules/storage/storage.module';
import { AiAgentModule } from '@modules/ai-agent/ai-agent.module';
import { PaymentsModule } from '@modules/payments/payments.module';
import { AnalyticsModule } from '@modules/analytics/analytics.module';
import { CustomersModule } from '@modules/customers/customers.module';
import { ProductsModule } from '@modules/products/products.module';
import { ReportsModule } from '@modules/reports/reports.module';
import { SheetsSyncModule } from '@modules/sheets-sync/sheets-sync.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { SubscriptionGuard } from '@modules/subscriptions/subscription.guard';
import { TenantsModule } from '@modules/tenants/tenants.module';
import { TransactionsModule } from '@modules/transactions/transactions.module';
import { UsersModule } from '@modules/users/users.module';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import Redis from 'ioredis';
import { ZodValidationPipe } from 'nestjs-zod';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    LoggerModule,
    AppCacheModule,
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      useFactory: (config: AppConfigService) => {
        const redisClient = new Redis({
          host: config.redis.host,
          port: config.redis.port,
          password: config.redis.password,
          connectTimeout: 30000,
          keepAlive: 5000,
          retryStrategy: (times: number) => {
            if (times > 20) return null;
            return Math.min(times * 300, 10000);
          },
        });
        // Prevent [ioredis] Unhandled error event — ThrottlerStorageRedisService
        // does not attach its own error handler on the client it creates.
        redisClient.on('error', () => {});

        return {
          throttlers: [{ ttl: config.throttle.ttl, limit: config.throttle.limit }],
          storage: new ThrottlerStorageRedisService(redisClient),
        };
      },
      inject: [AppConfigService],
    }),
    AuthModule,
    UsersModule,
    RolesModule,
    AbilitiesModule,
    MailModule,
    QueueModule,
    StorageModule,
    GatewayModule,
    HealthModule,
    TenantsModule,
    ProductsModule,
    CustomersModule,
    TransactionsModule,
    AnalyticsModule,
    ReportsModule,
    SubscriptionsModule,
    SheetsSyncModule,
    AiAgentModule,
    PaymentsModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TransformResponseInterceptor },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: AbilitiesGuard },
    { provide: APP_GUARD, useClass: SubscriptionGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*path');
    // TenantContextMiddleware must run after JWT auth (req.user is populated)
    consumer.apply(TenantContextMiddleware).forRoutes('*path');
  }
}
