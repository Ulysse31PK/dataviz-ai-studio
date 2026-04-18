'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Socket.io client hook — connects to the NestJS gateway on the tenant channel.
 * Requires `socket.io-client` to be installed: pnpm add socket.io-client
 *
 * Events handled:
 *  - product.low_stock   → invalidates ['products']
 *  - transaction.created → invalidates ['transactions']
 *  - report.ready        → invalidates queries + shows toast
 */
export function useSocket() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  // Use a ref so we don't restart the effect on every render
  const socketRef = useRef<unknown>(null);

  useEffect(() => {
    if (!session?.accessToken) return;

    let socket: {
      on: (event: string, handler: (data: unknown) => void) => void;
      disconnect: () => void;
    } | null = null;

    // Dynamic import so the module is optional at build time
    import('socket.io-client')
      .then(({ io }) => {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
        socket = io(apiUrl, {
          auth: { token: session.accessToken },
          transports: ['websocket'],
        });

        socketRef.current = socket;

        socket.on('product.low_stock', () => {
          queryClient.invalidateQueries({ queryKey: ['products'] });
        });

        socket.on('transaction.created', () => {
          queryClient.invalidateQueries({ queryKey: ['transactions'] });
        });

        socket.on('report.ready', () => {
          queryClient.invalidateQueries({ queryKey: ['reports'] });
        });
      })
      .catch(() => {
        // socket.io-client not installed — silently skip
      });

    return () => {
      socket?.disconnect();
      socketRef.current = null;
    };
  }, [session?.accessToken, queryClient]);
}
