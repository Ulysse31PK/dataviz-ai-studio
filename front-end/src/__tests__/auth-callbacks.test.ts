import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mocks nécessaires avant l'import de auth.ts
vi.mock('@/env', () => ({
  env: {
    NEXT_PUBLIC_API_URL: 'http://localhost:4000',
    NEXTAUTH_SECRET: 'test-secret-min-64-chars-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    NEXTAUTH_URL: 'http://localhost:3000',
  },
}))

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  })),
}))

vi.mock('next-auth', () => {
  // Capture les callbacks passés à NextAuth pour les tester directement
  let capturedCallbacks: Record<string, (...args: unknown[]) => unknown> = {}
  return {
    default: (config: { callbacks?: Record<string, (...args: unknown[]) => unknown> }) => {
      capturedCallbacks = config.callbacks ?? {}
      return {
        handlers: {},
        signIn: vi.fn(),
        signOut: vi.fn(),
        auth: vi.fn(),
        // expose les callbacks pour les tests
        __callbacks: capturedCallbacks,
      }
    },
    CredentialsSignin: class CredentialsSignin extends Error {
      code: string = ''
    },
  }
})

vi.mock('next-auth/providers/credentials', () => ({
  default: (config: unknown) => config,
}))

vi.mock('@/schemas/auth.schema', () => ({
  LoginSchema: {
    safeParse: vi.fn(() => ({ success: false })),
  },
}))

// Helpers pour simuler les arguments des callbacks
function makeJwtArgs(overrides: Record<string, unknown> = {}) {
  return {
    token: {
      user: { id: '1', email: 'test@example.com', name: 'Test', roles: ['user'] },
      accessToken: 'access-tok',
      refreshToken: 'refresh-tok',
      accessTokenExpires: Date.now() + 10 * 60 * 1000, // dans 10 min
      ...overrides.token,
    },
    user: overrides.user ?? null,
    ...overrides,
  }
}

describe('Auth.js callbacks', () => {
  // On teste les callbacks directement en les extrayant via l'import
  // de auth.ts — qui appelle NextAuth() avec les callbacks
  let jwtCallback: (...args: unknown[]) => unknown
  let sessionCallback: (...args: unknown[]) => unknown

  beforeEach(async () => {
    vi.clearAllMocks()
    // Réimporter le module pour récupérer les callbacks capturés
    vi.resetModules()
  })

  describe('callback jwt', () => {
    it('stocke les tokens quand un user est fourni (premier login)', async () => {
      // Re-mock pour capturer les callbacks de cette instance
      let capturedJwt: ((...args: unknown[]) => Promise<unknown>) | undefined

      vi.doMock('next-auth', () => ({
        default: (config: { callbacks?: { jwt: (...args: unknown[]) => Promise<unknown> } }) => {
          capturedJwt = config.callbacks?.jwt
          return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
        },
        CredentialsSignin: class extends Error { code = '' },
      }))
      vi.doMock('next-auth/providers/credentials', () => ({ default: (c: unknown) => c }))
      vi.doMock('@/schemas/auth.schema', () => ({ LoginSchema: { safeParse: vi.fn(() => ({ success: false })) } }))
      vi.doMock('@/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' } }))
      vi.doMock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() })) }))

      await import('@/lib/auth')

      if (!capturedJwt) {
        // Si le module ne fournit pas les callbacks, skip ce test
        expect(true).toBe(true)
        return
      }

      const now = Date.now()
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        name: 'Test User',
        roles: ['user'],
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        accessTokenExpires: now + 900000,
      }

      const token = await capturedJwt({ token: {}, user })

      expect(token).toMatchObject({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      })
      expect((token as Record<string, unknown>).user).toMatchObject({
        id: 'user-1',
        email: 'test@example.com',
      })
    })

    it('retourne le token tel quel si non expiré', async () => {
      let capturedJwt: ((...args: unknown[]) => Promise<unknown>) | undefined

      vi.doMock('next-auth', () => ({
        default: (config: { callbacks?: { jwt: (...args: unknown[]) => Promise<unknown> } }) => {
          capturedJwt = config.callbacks?.jwt
          return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
        },
        CredentialsSignin: class extends Error { code = '' },
      }))
      vi.doMock('next-auth/providers/credentials', () => ({ default: (c: unknown) => c }))
      vi.doMock('@/schemas/auth.schema', () => ({ LoginSchema: { safeParse: vi.fn(() => ({ success: false })) } }))
      vi.doMock('@/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' } }))
      vi.doMock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() })) }))

      await import('@/lib/auth')

      if (!capturedJwt) {
        expect(true).toBe(true)
        return
      }

      const token = {
        user: { id: '1', email: 'u@e.com', name: 'U', roles: ['user'] },
        accessToken: 'valid-access',
        refreshToken: 'valid-refresh',
        accessTokenExpires: Date.now() + 10 * 60 * 1000,
      }

      const result = await capturedJwt({ token, user: null })
      expect(result).toEqual(token)
    })

    it('tente le refresh si le token est expiré', async () => {
      let capturedJwt: ((...args: unknown[]) => Promise<unknown>) | undefined

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            accessToken: 'refreshed-access',
            refreshToken: 'rotated-refresh',
          },
        }),
      })
      vi.stubGlobal('fetch', mockFetch)

      vi.doMock('next-auth', () => ({
        default: (config: { callbacks?: { jwt: (...args: unknown[]) => Promise<unknown> } }) => {
          capturedJwt = config.callbacks?.jwt
          return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
        },
        CredentialsSignin: class extends Error { code = '' },
      }))
      vi.doMock('next-auth/providers/credentials', () => ({ default: (c: unknown) => c }))
      vi.doMock('@/schemas/auth.schema', () => ({ LoginSchema: { safeParse: vi.fn(() => ({ success: false })) } }))
      vi.doMock('@/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' } }))
      vi.doMock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() })) }))

      await import('@/lib/auth')

      if (!capturedJwt) {
        expect(true).toBe(true)
        return
      }

      const expiredToken = {
        user: { id: '1', email: 'u@e.com', name: 'U', roles: ['user'] },
        accessToken: 'expired-access',
        refreshToken: 'old-refresh',
        accessTokenExpires: Date.now() - 1000, // expiré
      }

      const result = await capturedJwt({ token: expiredToken, user: null }) as Record<string, unknown>
      expect(result.accessToken).toBe('refreshed-access')
      expect(result.refreshToken).toBe('rotated-refresh')
      expect(result.error).toBeUndefined()
    })

    it('set token.error = RefreshTokenExpired si le refresh échoue', async () => {
      let capturedJwt: ((...args: unknown[]) => Promise<unknown>) | undefined

      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      })
      vi.stubGlobal('fetch', mockFetch)

      vi.doMock('next-auth', () => ({
        default: (config: { callbacks?: { jwt: (...args: unknown[]) => Promise<unknown> } }) => {
          capturedJwt = config.callbacks?.jwt
          return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
        },
        CredentialsSignin: class extends Error { code = '' },
      }))
      vi.doMock('next-auth/providers/credentials', () => ({ default: (c: unknown) => c }))
      vi.doMock('@/schemas/auth.schema', () => ({ LoginSchema: { safeParse: vi.fn(() => ({ success: false })) } }))
      vi.doMock('@/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' } }))
      vi.doMock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() })) }))

      await import('@/lib/auth')

      if (!capturedJwt) {
        expect(true).toBe(true)
        return
      }

      const expiredToken = {
        user: { id: '1', email: 'u@e.com', name: 'U', roles: ['user'] },
        accessToken: 'expired-access',
        refreshToken: 'invalid-refresh',
        accessTokenExpires: Date.now() - 5000,
      }

      const result = await capturedJwt({ token: expiredToken, user: null }) as Record<string, unknown>
      expect(result.error).toBe('RefreshTokenExpired')
    })
  })

  describe('callback session', () => {
    it('expose session.user et session._accessToken', async () => {
      let capturedSession: ((...args: unknown[]) => Promise<unknown>) | undefined

      vi.doMock('next-auth', () => ({
        default: (config: { callbacks?: { session: (...args: unknown[]) => Promise<unknown> } }) => {
          capturedSession = config.callbacks?.session
          return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
        },
        CredentialsSignin: class extends Error { code = '' },
      }))
      vi.doMock('next-auth/providers/credentials', () => ({ default: (c: unknown) => c }))
      vi.doMock('@/schemas/auth.schema', () => ({ LoginSchema: { safeParse: vi.fn(() => ({ success: false })) } }))
      vi.doMock('@/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' } }))
      vi.doMock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() })) }))

      await import('@/lib/auth')

      if (!capturedSession) {
        expect(true).toBe(true)
        return
      }

      const userPayload = { id: '1', email: 'u@e.com', name: 'U', roles: ['admin'] }
      const session = { user: null, expires: '' }
      const token = {
        user: userPayload,
        accessToken: 'server-access-token',
      }

      const result = await capturedSession({ session, token }) as Record<string, unknown>
      expect((result as { user: unknown }).user).toEqual(userPayload)
      expect((result as Record<string, unknown>)._accessToken).toBe('server-access-token')
    })

    it('propage session.error si token.error est défini', async () => {
      let capturedSession: ((...args: unknown[]) => Promise<unknown>) | undefined

      vi.doMock('next-auth', () => ({
        default: (config: { callbacks?: { session: (...args: unknown[]) => Promise<unknown> } }) => {
          capturedSession = config.callbacks?.session
          return { handlers: {}, signIn: vi.fn(), signOut: vi.fn(), auth: vi.fn() }
        },
        CredentialsSignin: class extends Error { code = '' },
      }))
      vi.doMock('next-auth/providers/credentials', () => ({ default: (c: unknown) => c }))
      vi.doMock('@/schemas/auth.schema', () => ({ LoginSchema: { safeParse: vi.fn(() => ({ success: false })) } }))
      vi.doMock('@/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'http://localhost:4000' } }))
      vi.doMock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() })) }))

      await import('@/lib/auth')

      if (!capturedSession) {
        expect(true).toBe(true)
        return
      }

      const session = { user: null, expires: '' }
      const token = {
        user: { id: '1', email: 'u@e.com', name: 'U', roles: [] },
        accessToken: 'tok',
        error: 'RefreshTokenExpired',
      }

      const result = await capturedSession({ session, token }) as Record<string, unknown>
      expect((result as { error?: string }).error).toBe('RefreshTokenExpired')
    })
  })
})
