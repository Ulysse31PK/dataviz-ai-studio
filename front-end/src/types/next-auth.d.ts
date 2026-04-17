import type { User } from './auth.types';

declare module 'next-auth' {
  interface Session {
    user: User;
    // accessToken is intentionally absent — use /api/proxy for authenticated requests.
    // Token injection is handled server-side to prevent client-side exposure.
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
