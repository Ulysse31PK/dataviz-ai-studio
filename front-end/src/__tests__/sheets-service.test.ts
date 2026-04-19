/**
 * sheetsService — Vitest unit tests
 *
 * Tests getConfig (success + null on error), setupConfig, syncNow, disable.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { sheetsService } from '@/services/sheets.service'
import type { SheetsConfig } from '@/services/sheets.service'

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)
const mockDelete = vi.mocked(apiClient.delete)

// ── Fixtures ────────────────────────────────────────────────────────────────

const baseConfig: SheetsConfig = {
  id: 'cfg-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  tenantId: 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
  syncDirection: 'BIDIRECTIONAL',
  syncSchedule: '0 */6 * * *',
  lastSyncedAt: '2026-04-19T06:00:00.000Z',
  mappings: {
    name: 'A',
    quantity: 'B',
    price: 'C',
  },
  isEnabled: true,
}

describe('sheetsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── getConfig ──────────────────────────────────────────────────────────────

  describe('getConfig', () => {
    it('calls GET /sheets/config and returns config', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseConfig } })

      const result = await sheetsService.getConfig()

      expect(mockGet).toHaveBeenCalledWith('/sheets/config')
      expect(result).not.toBeNull()
      expect(result?.spreadsheetId).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms')
    })

    it('returns null when API throws (no config set up yet)', async () => {
      mockGet.mockRejectedValueOnce(new Error('404 Not Found'))

      const result = await sheetsService.getConfig()

      expect(result).toBeNull()
    })

    it('returns config with correct sync direction', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseConfig } })

      const result = await sheetsService.getConfig()

      expect(result?.syncDirection).toBe('BIDIRECTIONAL')
      expect(result?.isEnabled).toBe(true)
    })

    it('returns config with last sync timestamp', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseConfig } })

      const result = await sheetsService.getConfig()

      expect(result?.lastSyncedAt).toBe('2026-04-19T06:00:00.000Z')
    })
  })

  // ── setupConfig ────────────────────────────────────────────────────────────

  describe('setupConfig', () => {
    it('calls POST /sheets/config with spreadsheetId', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: baseConfig } })

      const result = await sheetsService.setupConfig({
        spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
      })

      expect(mockPost).toHaveBeenCalledWith('/sheets/config', {
        spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
      })
      expect(result.id).toBe(baseConfig.id)
    })

    it('calls POST /sheets/config with full payload', async () => {
      const pushConfig: SheetsConfig = { ...baseConfig, syncDirection: 'PUSH' }
      mockPost.mockResolvedValueOnce({ data: { data: pushConfig } })

      const payload = {
        spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
        syncDirection: 'PUSH' as const,
        mappings: { name: 'A', quantity: 'B' },
      }
      const result = await sheetsService.setupConfig(payload)

      expect(mockPost).toHaveBeenCalledWith('/sheets/config', payload)
      expect(result.syncDirection).toBe('PUSH')
    })
  })

  // ── syncNow ────────────────────────────────────────────────────────────────

  describe('syncNow', () => {
    it('calls POST /sheets/sync-now', async () => {
      const syncResult = {
        jobId: 'job-001',
        status: 'queued',
        direction: 'BIDIRECTIONAL',
      }
      mockPost.mockResolvedValueOnce({ data: { data: syncResult } })

      const result = await sheetsService.syncNow()

      expect(mockPost).toHaveBeenCalledWith('/sheets/sync-now')
      expect(result.jobId).toBe('job-001')
      expect(result.status).toBe('queued')
      expect(result.direction).toBe('BIDIRECTIONAL')
    })

    it('returns job info for tracking sync progress', async () => {
      mockPost.mockResolvedValueOnce({
        data: { data: { jobId: 'job-042', status: 'queued', direction: 'PULL' } },
      })

      const result = await sheetsService.syncNow()

      expect(typeof result.jobId).toBe('string')
      expect(typeof result.status).toBe('string')
    })
  })

  // ── disable ────────────────────────────────────────────────────────────────

  describe('disable', () => {
    it('calls DELETE /sheets/config', async () => {
      mockDelete.mockResolvedValueOnce({ data: {} })

      await sheetsService.disable()

      expect(mockDelete).toHaveBeenCalledWith('/sheets/config')
    })

    it('returns void after disabling', async () => {
      mockDelete.mockResolvedValueOnce({ data: {} })

      const result = await sheetsService.disable()

      expect(result).toBeUndefined()
    })
  })
})
