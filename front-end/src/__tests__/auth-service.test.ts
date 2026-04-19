/**
 * authService — Vitest unit tests
 *
 * Tests login, refresh, logout.
 * Note: authService uses the named export { apiClient } (not the default export).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api', () => ({
  apiClient: {
    post: vi.fn(),
  },
  // also expose default for other imports
  default: {
    post: vi.fn(),
  },
}))

import { apiClient } from '@/lib/api'
import { authService } from '@/services/auth.service'

const mockPost = vi.mocked(apiClient.post)

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── login ──────────────────────────────────────────────────────────────────

  describe('login', () => {
    it('calls POST /auth/login with email and password', async () => {
      const mockResponse = {
        data: {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          user: { id: 'user-1', email: 'user@example.com', name: 'User' },
        },
      }
      mockPost.mockResolvedValueOnce(mockResponse)

      const result = await authService.login('user@example.com', 'password123')

      expect(mockPost).toHaveBeenCalledWith('/auth/login', {
        email: 'user@example.com',
        password: 'password123',
      })
      expect(result).toBe(mockResponse)
    })
  })

  // ── refresh ────────────────────────────────────────────────────────────────

  describe('refresh', () => {
    it('calls POST /auth/refresh with refreshToken', async () => {
      const mockResponse = {
        data: { accessToken: 'new-access-token' },
      }
      mockPost.mockResolvedValueOnce(mockResponse)

      const result = await authService.refresh('refresh-token-value')

      expect(mockPost).toHaveBeenCalledWith('/auth/refresh', {
        refreshToken: 'refresh-token-value',
      })
      expect(result).toBe(mockResponse)
    })
  })

  // ── logout ─────────────────────────────────────────────────────────────────

  describe('logout', () => {
    it('calls POST /auth/logout', async () => {
      mockPost.mockResolvedValueOnce({ data: {} })

      await authService.logout()

      expect(mockPost).toHaveBeenCalledWith('/auth/logout')
    })
  })
})
