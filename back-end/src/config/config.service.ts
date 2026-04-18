import { Injectable } from '@nestjs/common';
import { ConfigService as NestConfigService } from '@nestjs/config';
import { EnvConfig } from './schemas/env.schema';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: NestConfigService<EnvConfig, true>) {}

  get nodeEnv(): string {
    return this.configService.get('NODE_ENV');
  }

  get isDevelopment(): boolean {
    return this.nodeEnv === 'development';
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get swaggerEnabled(): boolean {
    // Swagger is always disabled in production regardless of the env var
    if (this.isProduction) return false;
    return this.configService.get('SWAGGER_ENABLED');
  }

  get port(): number {
    return this.configService.get('PORT');
  }

  get apiPrefix(): string {
    return this.configService.get('API_PREFIX');
  }

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL');
  }

  get redis() {
    return {
      host: this.configService.get('REDIS_HOST'),
      port: this.configService.get('REDIS_PORT'),
      password: this.configService.get('REDIS_PASSWORD') ?? undefined,
    };
  }

  get jwt() {
    return {
      accessSecret: this.configService.get('JWT_ACCESS_SECRET'),
      accessExpiration: this.configService.get('JWT_ACCESS_EXPIRATION'),
      refreshSecret: this.configService.get('JWT_REFRESH_SECRET'),
      refreshExpiration: this.configService.get('JWT_REFRESH_EXPIRATION'),
      twoFaSecret: this.configService.get('JWT_TWO_FA_SECRET'),
    };
  }

  get mail() {
    return {
      provider: this.configService.get('MAIL_PROVIDER'),
      smtp: {
        host: this.configService.get('SMTP_HOST'),
        port: this.configService.get('SMTP_PORT'),
        user: this.configService.get('SMTP_USER'),
        password: this.configService.get('SMTP_PASSWORD'),
        from: this.configService.get('SMTP_FROM'),
      },
      resend: {
        apiKey: this.configService.get('RESEND_API_KEY'),
      },
      ses: {
        region: this.configService.get('AWS_SES_REGION'),
        accessKey: this.configService.get('AWS_SES_ACCESS_KEY'),
        secretKey: this.configService.get('AWS_SES_SECRET_KEY'),
      },
    };
  }

  get minio() {
    return {
      endpoint: this.configService.get('MINIO_ENDPOINT'),
      port: this.configService.get('MINIO_PORT'),
      useSSL: this.configService.get('MINIO_USE_SSL'),
      accessKey: this.configService.get('MINIO_ACCESS_KEY'),
      secretKey: this.configService.get('MINIO_SECRET_KEY'),
      bucket: this.configService.get('MINIO_BUCKET'),
    };
  }

  get throttle() {
    return {
      ttl: this.configService.get('THROTTLE_TTL'),
      limit: this.configService.get('THROTTLE_LIMIT'),
    };
  }

  get security() {
    return {
      loginMaxAttempts: this.configService.get('LOGIN_MAX_ATTEMPTS'),
      loginLockoutDuration: this.configService.get('LOGIN_LOCKOUT_DURATION'),
    };
  }

  get healthToken(): string | undefined {
    return this.configService.get('HEALTH_TOKEN');
  }

  get anthropic() {
    return {
      apiKey: this.configService.get('ANTHROPIC_API_KEY') ?? '',
      model: this.configService.get('ANTHROPIC_MODEL'),
      maxTokens: this.configService.get('ANTHROPIC_MAX_TOKENS'),
    };
  }

  get cinetpay() {
    return {
      apiKey: this.configService.get('CINETPAY_API_KEY') ?? '',
      siteId: this.configService.get('CINETPAY_SITE_ID') ?? '',
      secret: this.configService.get('CINETPAY_SECRET') ?? '',
      notifyUrl: this.configService.get('CINETPAY_NOTIFY_URL') ?? '',
    };
  }

  get googleSheets() {
    return {
      serviceAccountEmail: this.configService.get('GOOGLE_SERVICE_ACCOUNT_EMAIL') ?? '',
      privateKey: this.configService.get('GOOGLE_PRIVATE_KEY') ?? '',
    };
  }

  get frontendUrl(): string {
    return this.configService.get('FRONTEND_URL');
  }

  get allowedOrigins(): string[] {
    return this.configService.get('ALLOWED_ORIGINS');
  }

  get seed() {
    return {
      adminEmail: this.configService.get('SEED_ADMIN_EMAIL'),
      adminPassword: this.configService.get('SEED_ADMIN_PASSWORD'),
      adminName: this.configService.get('SEED_ADMIN_NAME'),
    };
  }

  get appName(): string {
    return this.configService.get('APP_NAME');
  }
}
