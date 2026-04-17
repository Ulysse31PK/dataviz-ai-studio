import { cookies } from 'next/headers';

const COOKIE_NAME = '__2fa_pending';

/**
 * GET — Consomme le token 2FA pending stocké en cookie HTTPOnly.
 * Retourne le token et supprime immédiatement le cookie (usage unique).
 */
export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) {
    return new Response(
      JSON.stringify({ error: 'No pending 2FA token or session expired' }),
      { status: 404, headers: { 'Content-Type': 'application/json' } },
    );
  }

  // Consommation one-time — invalide immédiatement le cookie
  cookieStore.delete(COOKIE_NAME);

  return new Response(JSON.stringify({ token }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
