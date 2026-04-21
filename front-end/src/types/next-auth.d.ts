import type { User } from './auth.types';

declare module 'next-auth' {
  interface Session {
    user: User;
    /** Access token — exposed for WebSocket connections (socket.io can't use the /api/proxy). */
    accessToken?: string;
    error?: 'RefreshTokenExpired';
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    user: User;
    accessToken: string;
    refreshToken: string;
    accessTokenExpires: number;
    error?: 'RefreshTokenExpired';
  }
}
