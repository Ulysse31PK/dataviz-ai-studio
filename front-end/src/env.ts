import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/** Treat empty strings as undefined for optional env vars (Zod v4 compat). */
const optUrl = z.preprocess(
  (val) => (val === "" ? undefined : val),
  z.url().optional(),
);

const optStr = z.preprocess(
  (val) => (val === "" ? undefined : val),
  z.string().optional(),
);

export const env = createEnv({
  server: {
    NEXTAUTH_SECRET: z.string().min(64),
    NEXTAUTH_URL: z.url(),
    SENTRY_DSN: optUrl,
    SENTRY_AUTH_TOKEN: optStr,
  },
  client: {
    NEXT_PUBLIC_API_URL: z.url(),
    NEXT_PUBLIC_POSTHOG_KEY: optStr,
    NEXT_PUBLIC_POSTHOG_HOST: z.preprocess(
      (val) => (val === "" ? undefined : val),
      z.url().default("https://eu.i.posthog.com"),
    ),
  },
  runtimeEnv: {
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    SENTRY_DSN: process.env.SENTRY_DSN,
    SENTRY_AUTH_TOKEN: process.env.SENTRY_AUTH_TOKEN,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  },
});
