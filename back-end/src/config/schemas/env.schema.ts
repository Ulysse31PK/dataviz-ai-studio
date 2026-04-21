import { z } from 'zod';

/** Zod v4: treat empty string as undefined so optional env vars don't fail min() checks */
const optStr = (schema: z.ZodString) =>
  z.preprocess((val) => (val === '' ? undefined : val), schema.optional());

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_NAME: z.string().min(1).default('App'),
  PORT: z.coerce.number().default(4000),
  API_PREFIX: z.string().default('api/v1'),

  DATABASE_URL: z.string().url(),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z
    .string()
    .optional()
    .refine((val) => !val || val.length >= 16, {
      message: 'REDIS_PASSWORD must be at least 16 characters when set',
    }),

  JWT_ACCESS_SECRET: z.string().min(64),
  JWT_ACCESS_EXPIRATION: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(64),
  JWT_REFRESH_EXPIRATION: z.string().default('7d'),
  JWT_TWO_FA_SECRET: z.string().min(64),

  LOGIN_MAX_ATTEMPTS: z.coerce.number().default(5),
  LOGIN_LOCKOUT_DURATION: z.coerce.number().default(900),

  MAIL_PROVIDER: z.enum(['smtp', 'resend', 'ses']).default('smtp'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  SMTP_FROM: z.string().default('App <noreply@example.com>'),
  RESEND_API_KEY: z.string().default(''),
  AWS_SES_REGION: z.string().default(''),
  AWS_SES_ACCESS_KEY: z.string().default(''),
  AWS_SES_SECRET_KEY: z.string().default(''),

  MINIO_ENDPOINT: z.string().default('localhost'),
  MINIO_PORT: z.coerce.number().default(9000),
  MINIO_USE_SSL: z
    .string()
    .default('false')
    .transform((val) => val === 'true'),
  MINIO_ACCESS_KEY: z.string().min(1),
  MINIO_SECRET_KEY: z.string().min(1),
  MINIO_BUCKET: z.string().default('uploads'),

  THROTTLE_TTL: z.coerce.number().default(60000),
  THROTTLE_LIMIT: z.coerce.number().default(60),

  SEED_ADMIN_EMAIL: z.string().email().default('admin@example.com'),
  SEED_ADMIN_PASSWORD: z
    .string()
    .optional()
    .refine((val) => !val || val.length >= 16, {
      message: 'SEED_ADMIN_PASSWORD must be at least 16 characters when set',
    }),
  SEED_ADMIN_NAME: z.string().default('Super Admin'),

  ANTHROPIC_API_KEY: optStr(z.string().min(1)),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-4-6'),
  ANTHROPIC_MAX_TOKENS: z.coerce.number().default(4096),

  // CinetPay payment gateway (optional — only required in prod with billing)
  CINETPAY_API_KEY: optStr(z.string().min(1)),
  CINETPAY_SITE_ID: optStr(z.string().min(1)),
  CINETPAY_SECRET: optStr(z.string().min(1)),
  CINETPAY_NOTIFY_URL: z.preprocess((val) => (val === '' ? undefined : val), z.string().url().optional()),

  // Google Sheets sync (optional)
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.preprocess((val) => (val === '' ? undefined : val), z.string().email().optional()),
  GOOGLE_PRIVATE_KEY: optStr(z.string().min(1)),

  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  HEALTH_TOKEN: optStr(z.string().min(1)),

  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((val) => val.split(',').map((s) => s.trim()))
    .refine((origins) => origins.every((o) => URL.canParse(o)), {
      message: 'ALLOWED_ORIGINS must contain valid URLs',
    }),

  SWAGGER_ENABLED: z
    .string()
    .default('false')
    .transform((val) => val === 'true'),

  SENTRY_DSN: z.string().default(''),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().default(''),
});

export const envSchemaWithRefinements = envSchema.superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production') {
    for (const origin of data.ALLOWED_ORIGINS) {
      if (!origin.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `ALLOWED_ORIGINS: "${origin}" must use https:// in production`,
          path: ['ALLOWED_ORIGINS'],
        });
      }
    }

    // FRONTEND_URL is used to build email links — it must be an allowed CORS origin
    if (!data.ALLOWED_ORIGINS.includes(data.FRONTEND_URL)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `FRONTEND_URL "${data.FRONTEND_URL}" must be listed in ALLOWED_ORIGINS`,
        path: ['FRONTEND_URL'],
      });
    }

    // DATABASE_URL ne doit pas utiliser les credentials PostgreSQL par défaut en production
    const DEFAULT_PG_PATTERNS = ['postgres:postgres@', 'postgres:password@', ':5432/postgres'];
    if (DEFAULT_PG_PATTERNS.some((pattern) => data.DATABASE_URL.includes(pattern))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'DATABASE_URL uses default PostgreSQL credentials. Change POSTGRES_USER and POSTGRES_PASSWORD before deploying to production.',
        path: ['DATABASE_URL'],
      });
    }

    // Redis must be password-protected in production (JTI blacklist + BullMQ jobs are stored there)
    if (!data.REDIS_PASSWORD || data.REDIS_PASSWORD.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'REDIS_PASSWORD is required in production (min 16 characters). Generate with: openssl rand -hex 16',
        path: ['REDIS_PASSWORD'],
      });
    }
  }

  // Validate that required credentials are present for the selected mail provider
  if (data.MAIL_PROVIDER === 'resend' && !data.RESEND_API_KEY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'RESEND_API_KEY is required when MAIL_PROVIDER=resend',
      path: ['RESEND_API_KEY'],
    });
  }

  if (data.MAIL_PROVIDER === 'ses') {
    if (!data.AWS_SES_REGION) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'AWS_SES_REGION is required when MAIL_PROVIDER=ses',
        path: ['AWS_SES_REGION'],
      });
    }
    if (!data.AWS_SES_ACCESS_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'AWS_SES_ACCESS_KEY is required when MAIL_PROVIDER=ses',
        path: ['AWS_SES_ACCESS_KEY'],
      });
    }
    if (!data.AWS_SES_SECRET_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'AWS_SES_SECRET_KEY is required when MAIL_PROVIDER=ses',
        path: ['AWS_SES_SECRET_KEY'],
      });
    }
  }
});

export type EnvConfig = z.infer<typeof envSchema>;
