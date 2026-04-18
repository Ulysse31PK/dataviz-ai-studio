'use client';

import { useSocket } from '@/hooks/use-socket';

/**
 * Invisible component that initializes the Socket.io connection.
 * Rendered inside the dashboard layout so every dashboard page
 * gets real-time invalidation without touching Server Components.
 */
export function SocketInitializer() {
  useSocket();
  return null;
}
