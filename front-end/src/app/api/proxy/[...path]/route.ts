import { auth } from '@/lib/auth';
import { env } from '@/env';
import { randomUUID } from 'crypto';
import type { NextRequest } from 'next/server';

// Segments de premier niveau autorisés à être proxifiés vers le backend
const ALLOWED_PREFIXES = ['auth', 'users', 'roles', 'abilities', 'health'];

async function handler(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const session = await auth();

  if (!session) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    );
  }

  if (session.error === 'RefreshTokenExpired') {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'TOKEN_EXPIRED', message: 'Session expired' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const { path } = await params;

  // Valider le premier segment du chemin contre la liste blanche
  const firstSegment = path[0];
  if (!firstSegment || !ALLOWED_PREFIXES.includes(firstSegment)) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'FORBIDDEN', message: 'Path not allowed' } }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const url = new URL(request.url);
  const backendUrl = `${env.NEXT_PUBLIC_API_URL}/api/v1/${path.join('/')}${url.search}`;

  // _accessToken is injected server-side in the session callback — not part of the public session type
  const accessToken = (session as unknown as Record<string, unknown>)._accessToken as string | undefined;

  if (!accessToken) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Missing token' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const correlationId = request.headers.get('X-Correlation-Id') ?? randomUUID();

  // Transmettre le Content-Type d'origine pour supporter JSON et multipart/form-data
  const contentType = request.headers.get('Content-Type');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  const response = await fetch(backendUrl, {
    method: request.method,
    headers: {
      ...(contentType ? { 'Content-Type': contentType } : {}),
      Authorization: `Bearer ${accessToken}`,
      'X-Correlation-Id': correlationId,
    },
    // arrayBuffer() préserve les données binaires (fichiers, multipart)
    ...(hasBody && { body: await request.arrayBuffer() }),
    signal: controller.signal,
  }).finally(() => clearTimeout(timeout));

  // M-10 : les endpoints DELETE retournent 204 No Content (corps vide).
  // Appeler response.json() sur un corps vide lève une SyntaxError → 500 côté client.
  const isNoContent = response.status === 204;
  const data = isNoContent ? null : await response.json();

  return new Response(data !== null ? JSON.stringify(data) : null, {
    status: response.status,
    ...(data !== null ? { headers: { 'Content-Type': 'application/json' } } : {}),
  });
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
