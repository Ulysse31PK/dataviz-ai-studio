'use client';

import posthog from 'posthog-js';
import { env } from '@/env';

export function initPostHog(): void {
  if (typeof window === 'undefined' || !env.NEXT_PUBLIC_POSTHOG_KEY) return;

  posthog.init(env.NEXT_PUBLIC_POSTHOG_KEY, {
    api_host: env.NEXT_PUBLIC_POSTHOG_HOST,
    capture_pageview: false,
    capture_pageleave: true,
    // RGPD: opt-out par défaut — le tracking ne démarre que sur consentement explicite
    opt_out_capturing_by_default: true,
    persistence: 'localStorage',
  });
}

/** Appelé quand l'utilisateur accepte le tracking analytics */
export function acceptAnalytics(): void {
  posthog.opt_in_capturing();
}

/** Appelé quand l'utilisateur refuse ou retire son consentement */
export function declineAnalytics(): void {
  posthog.opt_out_capturing();
}

/** Retourne true si l'utilisateur a donné son consentement */
export function hasAnalyticsConsent(): boolean {
  return !posthog.has_opted_out_capturing();
}

export { posthog };
