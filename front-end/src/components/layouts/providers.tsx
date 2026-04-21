'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';
import { signOut } from 'next-auth/react';
import posthog from 'posthog-js';
import { PostHogProvider } from 'posthog-js/react';
import { useEffect, useRef, useState } from 'react';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { authBroadcastChannel } from '@/lib/api';
import { initPostHog } from '@/lib/posthog';
import { createQueryClient } from '@/lib/query-client';

function PostHogPageView(): null {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (pathname) {
      const url = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
      posthog.capture('$pageview', { $current_url: url });
    }
  }, [pathname, searchParams]);

  return null;
}

interface ProvidersProps {
  children: React.ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(() => createQueryClient());
  const postHogInitialized = useRef(false);

  useEffect(() => {
    if (!postHogInitialized.current) {
      initPostHog();
      postHogInitialized.current = true;
    }
  }, []);

  // M-03 — Écoute les messages de logout diffusés par les autres onglets.
  // Quand un onglet reçoit un 401 et appelle signOut(), il broadcast 'logout'
  // via authBroadcastChannel. Les autres onglets l'écoutent ici et signOut immédiatement.
  useEffect(() => {
    const channel = authBroadcastChannel;
    if (!channel) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'logout') {
        signOut({ redirect: true, callbackUrl: '/login' });
      }
    };
    channel.addEventListener('message', handler);
    return () => channel.removeEventListener('message', handler);
  }, []);

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <PostHogProvider client={posthog}>
          <TooltipProvider>
            <PostHogPageView />
            {children}
            <Toaster richColors position="top-right" />
          </TooltipProvider>
        </PostHogProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
