import { NextRequest, NextResponse } from 'next/server';
import NextAuth from 'next-auth';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import authConfig from './lib/auth.config';

const { auth } = NextAuth(authConfig);

const intlMiddleware = createMiddleware(routing);

const PROTECTED_PATTERNS = ['/dashboard'];
const AUTH_PATTERNS = ['/login'];

function getLocaleFromPath(pathname: string): string {
  return pathname.match(/^\/(fr|en)/)?.[1] ?? routing.defaultLocale;
}

function stripLocale(pathname: string): string {
  return pathname.replace(/^\/(fr|en)/, '') || '/';
}

function generateNonce(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return btoa(String.fromCharCode(...array));
}

function buildCsp(nonce: string): string {
  // PostHog makes direct browser requests — must be in connect-src
  // Validated to be https:// at startup via env.ts (NEXT_PUBLIC_POSTHOG_HOST schema)
  const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com';

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    // Nonce-based styles — no unsafe-inline. Tailwind v4 uses a CSS file, no inline styles needed.
    `style-src 'self' 'nonce-${nonce}'`,
    // data: kept for Next.js <Image> base64 blur placeholders
    "img-src 'self' data:",
    // API calls go through /api/proxy (same-origin) — no external API URL needed
    `connect-src 'self' ${posthogHost}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export default auth(
  (request: NextRequest & { auth: { user?: unknown } | null }) => {
    const { pathname } = request.nextUrl;
    const session = request.auth;
    const pathnameNoLocale = stripLocale(pathname);
    const nonce = generateNonce();

    const isProtected = PROTECTED_PATTERNS.some(
      (path) =>
        pathnameNoLocale === path || pathnameNoLocale.startsWith(`${path}/`),
    );
    const isAuthPage = AUTH_PATTERNS.some((path) => pathnameNoLocale === path);

    if (isProtected && !session?.user) {
      const locale = getLocaleFromPath(pathname);
      const loginUrl = new URL(`/${locale}/login`, request.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      const response = NextResponse.redirect(loginUrl);
      response.headers.set('Content-Security-Policy', buildCsp(nonce));
      return response;
    }

    if (isAuthPage && session?.user) {
      const locale = getLocaleFromPath(pathname);
      const response = NextResponse.redirect(
        new URL(`/${locale}/dashboard`, request.url),
      );
      response.headers.set('Content-Security-Policy', buildCsp(nonce));
      return response;
    }

    // Transmettre le nonce aux Server Components via header de requête
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);

    const response = intlMiddleware(
      new NextRequest(request, { headers: requestHeaders }),
    );
    response.headers.set('Content-Security-Policy', buildCsp(nonce));
    return response;
  },
);

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
