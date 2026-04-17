import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    tracesSampleRate: 1.0,
    debug: false,
    beforeSend(event) {
      // Redact 2FA pending tokens that may appear in CredentialsSignin error codes.
      // These tokens are short-lived JWTs passed through NextAuth's error mechanism
      // and must not leak into error tracking reports.
      if (event.exception?.values) {
        for (const ex of event.exception.values) {
          if (ex.value?.includes('2fa:')) {
            ex.value = ex.value.replace(/2fa:[^\s"']*/g, '2fa:[REDACTED]');
          }
        }
      }
      if (event.extra) {
        const extra = event.extra as Record<string, unknown>;
        for (const key of Object.keys(extra)) {
          const val = extra[key];
          if (typeof val === 'string' && val.includes('2fa:')) {
            extra[key] = val.replace(/2fa:[^\s"']*/g, '2fa:[REDACTED]');
          }
        }
      }
      return event;
    },
  });
}
