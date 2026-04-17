import axios from 'axios';
import { signOut } from 'next-auth/react';

export const apiClient = axios.create({
  baseURL: '/api/proxy',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Token injection is handled server-side in /api/proxy/[...path]/route.ts
// No client-side token access needed here

let isLoggingOut = false;

// Canal BroadcastChannel pour propager le logout entre les onglets ouverts (M-03).
// À la réception d'un 401, on diffuse un message 'logout' à tous les onglets du même
// origin afin qu'ils signOut immédiatement sans attendre leur prochain appel API.
export const authBroadcastChannel =
  typeof window !== 'undefined' ? new BroadcastChannel('auth') : null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && !isLoggingOut) {
      isLoggingOut = true;
      authBroadcastChannel?.postMessage({ type: 'logout' });
      await signOut({ redirect: true, callbackUrl: '/login' });
    }
    return Promise.reject(error);
  },
);

export default apiClient;
