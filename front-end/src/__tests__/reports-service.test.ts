/**
 * reportsService — Vitest unit tests
 *
 * Tests generate (with/without filters) and getStatus.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { reportsService } from '@/services/reports.service'
import type { Report } from '@/services/reports.service'

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)

// ── Fixtures ────────────────────────────────────────────────────────────────

const pendingReport: Report = {
  reportId: 'rpt-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  status: 'PENDING',
}

const readyReport: Report = {
  reportId: 'rpt-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  status: 'READY',
  url: 'https://storage.dataviz.studio/reports/rpt-aaa.pdf',
}

describe('reportsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── generate ───────────────────────────────────────────────────────────────

  describe('generate', () => {
    it('calls POST /reports without params by default', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: pendingReport } })

      const result = await reportsService.generate()

      expect(mockPost).toHaveBeenCalledWith('/reports', undefined)
      expect(result.status).toBe('PENDING')
      expect(result.reportId).toBe(pendingReport.reportId)
    })

    it('calls POST /reports with date range and type filters', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: pendingReport } })

      await reportsService.generate({ from: '2026-04-01', to: '2026-04-30', type: 'SALES' })

      expect(mockPost).toHaveBeenCalledWith('/reports', {
        from: '2026-04-01',
        to: '2026-04-30',
        type: 'SALES',
      })
    })

    it('returns PENDING status immediately after generation', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: pendingReport } })

      const result = await reportsService.generate({ type: 'INVENTORY' })

      expect(result.status).toBe('PENDING')
      expect(result.url).toBeUndefined()
    })
  })

  // ── getStatus ──────────────────────────────────────────────────────────────

  describe('getStatus', () => {
    it('calls GET /reports/:id', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: readyReport } })

      const result = await reportsService.getStatus(pendingReport.reportId)

      expect(mockGet).toHaveBeenCalledWith(`/reports/${pendingReport.reportId}`)
      expect(result.status).toBe('READY')
    })

    it('returns READY report with download URL', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: readyReport } })

      const result = await reportsService.getStatus(readyReport.reportId)

      expect(result.url).toBe('https://storage.dataviz.studio/reports/rpt-aaa.pdf')
      expect(result.reportId).toBe(readyReport.reportId)
    })

    it('returns FAILED status when report generation failed', async () => {
      const failedReport: Report = {
        reportId: pendingReport.reportId,
        status: 'FAILED',
      }
      mockGet.mockResolvedValueOnce({ data: { data: failedReport } })

      const result = await reportsService.getStatus(failedReport.reportId)

      expect(result.status).toBe('FAILED')
      expect(result.url).toBeUndefined()
    })

    it('returns GENERATING status while report is being built', async () => {
      const generatingReport: Report = {
        reportId: pendingReport.reportId,
        status: 'GENERATING',
      }
      mockGet.mockResolvedValueOnce({ data: { data: generatingReport } })

      const result = await reportsService.getStatus(generatingReport.reportId)

      expect(result.status).toBe('GENERATING')
    })
  })
})
