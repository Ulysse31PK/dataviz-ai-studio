import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock @/lib/auth
vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}))

// Mock @/env
vi.mock('@/env', () => ({
  env: {
    NEXT_PUBLIC_API_URL: 'http://localhost:4000',
  },
}))

// Mock du module crypto Node.js pour intercepter randomUUID
vi.mock('crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('crypto')>()
  return {
    ...actual,
    randomUUID: () => 'test-uuid-1234',
  }
})

import { auth } from '@/lib/auth'

const mockAuth = vi.mocked(auth)

function makeRequest(
  method: string,
  url: string,
  headers: Record<string, string> = {},
  body?: string,
) {
  return {
    url,
    method,
    headers: {
      get: (key: string) => headers[key] ?? null,
    },
    text: async () => body ?? '',
    nextUrl: new URL(url),
  } as unknown as import('next/server').NextRequest
}

async function callHandler(
  request: import('next/server').NextRequest,
  pathSegments: string[],
) {
  const { GET } = await import('@/app/api/proxy/[...path]/route')
  return GET(request, { params: Promise.resolve({ path: pathSegments }) })
}

describe('GET /api/proxy/[...path]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset module cache between tests for clean imports
  })

  it('retourne 401 si pas de session', async () => {
    mockAuth.mockResolvedValue(null)
    const request = makeRequest('GET', 'http://localhost:3000/api/proxy/users')
    const response = await callHandler(request, ['users'])
    expect(response.status).toBe(401)
    const body = await response.json()
    expect(body.success).toBe(false)
    expect(body.error.code).toBe('UNAUTHORIZED')
  })

  it('retourne 401 si session expirée (RefreshTokenExpired)', async () => {
    mockAuth.mockResolvedValue({ error: 'RefreshTokenExpired', user: {} } as unknown as Awaited<ReturnType<typeof auth>>)
    const request = makeRequest('GET', 'http://localhost:3000/api/proxy/users')
    const response = await callHandler(request, ['users'])
    expect(response.status).toBe(401)
    const body = await response.json()
    expect(body.success).toBe(false)
    expect(body.error.code).toBe('TOKEN_EXPIRED')
  })

  it('retourne 403 si le premier segment n\'est pas dans ALLOWED_PREFIXES', async () => {
    mockAuth.mockResolvedValue({ user: {}, _accessToken: 'tok' } as unknown as Awaited<ReturnType<typeof auth>>)
    const request = makeRequest('GET', 'http://localhost:3000/api/proxy/admin-panel/secret')
    const response = await callHandler(request, ['admin-panel', 'secret'])
    expect(response.status).toBe(403)
    const body = await response.json()
    expect(body.success).toBe(false)
    expect(body.error.code).toBe('FORBIDDEN')
  })

  it('retourne 403 si le chemin est vide', async () => {
    mockAuth.mockResolvedValue({ user: {}, _accessToken: 'tok' } as unknown as Awaited<ReturnType<typeof auth>>)
    const request = makeRequest('GET', 'http://localhost:3000/api/proxy/')
    const response = await callHandler(request, [])
    expect(response.status).toBe(403)
    const body = await response.json()
    expect(body.success).toBe(false)
    expect(body.error.code).toBe('FORBIDDEN')
  })

  it('retourne 401 si session valide mais pas d\'accessToken', async () => {
    mockAuth.mockResolvedValue({ user: {} } as unknown as Awaited<ReturnType<typeof auth>>)
    const request = makeRequest('GET', 'http://localhost:3000/api/proxy/users')
    const response = await callHandler(request, ['users'])
    expect(response.status).toBe(401)
    const body = await response.json()
    expect(body.error.code).toBe('UNAUTHORIZED')
  })

  it('transmet X-Correlation-Id existant et proxifie vers le backend', async () => {
    mockAuth.mockResolvedValue({ user: {}, _accessToken: 'my-token' } as unknown as Awaited<ReturnType<typeof auth>>)

    const backendResponse = { success: true, data: [] }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      json: async () => backendResponse,
      status: 200,
    }))

    const request = makeRequest(
      'GET',
      'http://localhost:3000/api/proxy/users',
      { 'X-Correlation-Id': 'existing-correlation-id' },
    )
    const response = await callHandler(request, ['users'])
    expect(response.status).toBe(200)

    const fetchCall = vi.mocked(fetch).mock.calls[0]
    expect(fetchCall[0]).toBe('http://localhost:4000/api/v1/users')
    const fetchOptions = fetchCall[1] as RequestInit
    expect((fetchOptions.headers as Record<string, string>)['X-Correlation-Id']).toBe('existing-correlation-id')
    expect((fetchOptions.headers as Record<string, string>)['Authorization']).toBe('Bearer my-token')
  })

  it('génère un X-Correlation-Id si absent (UUID valide)', async () => {
    mockAuth.mockResolvedValue({ user: {}, _accessToken: 'my-token' } as unknown as Awaited<ReturnType<typeof auth>>)

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      json: async () => ({ success: true }),
      status: 200,
    }))

    const request = makeRequest('GET', 'http://localhost:3000/api/proxy/health')
    const response = await callHandler(request, ['health'])
    expect(response.status).toBe(200)

    const fetchCall = vi.mocked(fetch).mock.calls[0]
    const fetchOptions = fetchCall[1] as RequestInit
    const correlationId = (fetchOptions.headers as Record<string, string>)['X-Correlation-Id']
    // Doit être un UUID v4 valide généré automatiquement
    expect(correlationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    )
  })

  it('accepte tous les préfixes autorisés', async () => {
    const allowedPrefixes = ['auth', 'users', 'roles', 'abilities', 'storage', 'health']

    for (const prefix of allowedPrefixes) {
      mockAuth.mockResolvedValue({ user: {}, _accessToken: 'tok' } as unknown as Awaited<ReturnType<typeof auth>>)

      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        json: async () => ({ success: true }),
        status: 200,
      }))

      const request = makeRequest('GET', `http://localhost:3000/api/proxy/${prefix}`)
      const response = await callHandler(request, [prefix])
      // Should NOT return 403 for allowed prefixes
      expect(response.status).not.toBe(403)
    }
  })
})
