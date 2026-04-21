import type { MeResponse, User } from "@/types/auth.types";

import Credentials from "next-auth/providers/credentials";
import { CredentialsSignin } from "next-auth";
import { LoginSchema } from "@/schemas/auth.schema";
import NextAuth from "next-auth";
import { cookies } from "next/headers";
import { env } from "@/env";

const TWO_FA_PENDING_COOKIE = '__2fa_pending';

const ACCESS_TOKEN_TTL = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

function fetchWithTimeout(
  url: string,
  options: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  return fetch(url, { ...options, signal: controller.signal }).finally(() =>
    clearTimeout(timeout),
  );
}

async function refreshAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  accessTokenExpires: number;
} | null> {
  try {
    const response = await fetchWithTimeout(
      `${env.NEXT_PUBLIC_API_URL}/api/v1/auth/refresh`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      },
    );
    if (!response.ok) return null;
    const { data } = (await response.json()) as {
      data: { accessToken: string; refreshToken?: string };
    };

    // M6: if the server did not rotate the refresh token, treat as failure
    if (!data.refreshToken) return null;

    return {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL,
    };
  } catch {
    return null;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        twoFactorToken: { label: "2FA Token", type: "text" },
        totpCode: { label: "TOTP Code", type: "text" },
      },
      async authorize(credentials) {
        // ── Path A: finalize 2FA authentication ──────────────────────────────
        if (credentials?.twoFactorToken && credentials?.totpCode) {
          const twoFaResponse = await fetchWithTimeout(
            `${env.NEXT_PUBLIC_API_URL}/api/v1/auth/2fa/authenticate`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                twoFactorToken: credentials.twoFactorToken,
                code: credentials.totpCode,
              }),
            },
          ).catch(() => null);

          if (!twoFaResponse?.ok) return null;

          const { data: tokens } = (await twoFaResponse.json()) as {
            data: { accessToken: string; refreshToken: string };
          };

          const meResponse = await fetchWithTimeout(
            `${env.NEXT_PUBLIC_API_URL}/api/v1/auth/me`,
            { headers: { Authorization: `Bearer ${tokens.accessToken}` } },
          ).catch(() => null);

          if (!meResponse?.ok) return null;

          const { data: me } = (await meResponse.json()) as {
            data: MeResponse;
          };

          return {
            id: me.id,
            email: me.email,
            name: me.name,
            roles: me.roles,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL,
          } as User & {
            accessToken: string;
            refreshToken: string;
            accessTokenExpires: number;
          };
        }

        // ── Path B: standard login (email + password) ─────────────────────
        const parsed = LoginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const response = await fetchWithTimeout(
          `${env.NEXT_PUBLIC_API_URL}/api/v1/auth/login`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(parsed.data),
          },
        ).catch(() => null);

        if (!response?.ok) {
          // 403 = admin account without 2FA configured
          if (response?.status === 403) {
            const err = new CredentialsSignin();
            err.code = "admin_2fa_required";
            throw err;
          }
          return null;
        }

        const { data: loginData } = (await response.json()) as {
          data: {
            requiresTwoFactor?: boolean;
            twoFactorToken?: string;
            accessToken?: string;
            refreshToken?: string;
          };
        };

        // 2FA required — stocker le token dans un cookie HTTPOnly (pas dans err.code)
        if (loginData.requiresTwoFactor && loginData.twoFactorToken) {
          const cookieStore = await cookies();
          cookieStore.set(TWO_FA_PENDING_COOKIE, loginData.twoFactorToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 300, // 5 minutes — aligné sur le TTL du token backend
            path: '/',
          });
          const err = new CredentialsSignin();
          err.code = '2fa_pending';
          throw err;
        }

        const meResponse = await fetchWithTimeout(
          `${env.NEXT_PUBLIC_API_URL}/api/v1/auth/me`,
          { headers: { Authorization: `Bearer ${loginData.accessToken}` } },
        ).catch(() => null);

        if (!meResponse?.ok) return null;

        const { data: me } = (await meResponse.json()) as { data: MeResponse };

        return {
          id: me.id,
          email: me.email,
          name: me.name,
          roles: me.roles,
          accessToken: loginData.accessToken,
          refreshToken: loginData.refreshToken,
          accessTokenExpires: Date.now() + ACCESS_TOKEN_TTL,
        } as User & {
          accessToken: string;
          refreshToken: string;
          accessTokenExpires: number;
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as User & {
          accessToken: string;
          refreshToken: string;
          accessTokenExpires: number;
        };
        token.user = {
          id: u.id,
          email: u.email ?? "",
          name: u.name ?? "",
          roles: u.roles,
        };
        token.accessToken = u.accessToken;
        token.refreshToken = u.refreshToken;
        token.accessTokenExpires = u.accessTokenExpires;
        return token;
      }

      const expires = token.accessTokenExpires as number | undefined;
      if (expires && Date.now() < expires) {
        return token;
      }

      const refreshed = await refreshAccessToken(token.refreshToken as string);
      if (!refreshed) {
        token.error = "RefreshTokenExpired";
        return token;
      }

      token.accessToken = refreshed.accessToken;
      token.refreshToken = refreshed.refreshToken;
      token.accessTokenExpires = refreshed.accessTokenExpires;
      token.error = undefined;
      return token;
    },
    async session({ session, token }) {
      // Cast via unknown to bypass AdapterUser constraint — our session type is fully augmented
      session.user = token.user as unknown as typeof session.user;
      // Exposed for WebSocket connections (socket.io-client can't use the /api/proxy).
      // The /api/proxy route also reads token.accessToken directly from the JWT, not from here.
      session.accessToken = token.accessToken as string;
      if (token.error) {
        session.error = token.error as "RefreshTokenExpired";
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60, // M5: 7 jours (défaut Auth.js = 30 jours)
    updateAge: 24 * 60 * 60, // Renouvelle le cookie si actif depuis plus de 24h
  },
});
