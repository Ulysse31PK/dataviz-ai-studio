import { describe, it, expect, vi, beforeEach } from 'vitest'

// Stocke les valeurs du mock de cookies
let mockCookieValue: string | undefined = undefined
let deletedCookie: string | undefined = undefined

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      if (name === '__2fa_pending' && mockCookieValue !== undefined) {
        return { value: mockCookieValue }
      }
      return undefined
    },
    delete: (name: string) => {
      deletedCookie = name
    },
  })),
}))

describe('GET /api/auth/2fa-pending', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCookieValue = undefined
    deletedCookie = undefined
  })

  it('retourne 404 si le cookie __2fa_pending est absent', async () => {
    mockCookieValue = undefined
    const { GET } = await import('@/app/api/auth/2fa-pending/route')
    const response = await GET()
    expect(response.status).toBe(404)
    const body = await response.json()
    expect(body.error).toBe('No pending 2FA token or session expired')
  })

  it('retourne 200 avec le token si le cookie est présent', async () => {
    mockCookieValue = 'my-2fa-token-abc123'
    const { GET } = await import('@/app/api/auth/2fa-pending/route')
    const response = await GET()
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.token).toBe('my-2fa-token-abc123')
  })

  it('supprime le cookie après l\'avoir retourné (usage unique)', async () => {
    mockCookieValue = 'my-2fa-token-abc123'
    const { GET } = await import('@/app/api/auth/2fa-pending/route')
    await GET()
    expect(deletedCookie).toBe('__2fa_pending')
  })

  it('ne supprime pas le cookie si celui-ci est absent', async () => {
    mockCookieValue = undefined
    const { GET } = await import('@/app/api/auth/2fa-pending/route')
    await GET()
    expect(deletedCookie).toBeUndefined()
  })

  it('retourne un Content-Type application/json', async () => {
    mockCookieValue = 'some-token'
    const { GET } = await import('@/app/api/auth/2fa-pending/route')
    const response = await GET()
    expect(response.headers.get('Content-Type')).toBe('application/json')
  })

  it('retourne un Content-Type application/json sur 404', async () => {
    mockCookieValue = undefined
    const { GET } = await import('@/app/api/auth/2fa-pending/route')
    const response = await GET()
    expect(response.headers.get('Content-Type')).toBe('application/json')
  })
})
