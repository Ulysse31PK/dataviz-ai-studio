/**
 * analyticsService — Vitest unit tests
 *
 * Verifies that the service builds the correct API calls and maps
 * the response envelope `data.data` correctly.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mock apiClient before importing the service ────────────────────────────
vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { analyticsService } from '@/services/analytics.service'

const mockGet = vi.mocked(apiClient.get)

describe('analyticsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── getRevenue ─────────────────────────────────────────────────────────────

  describe('getRevenue', () => {
    const revenueData = [
      { period: '2026-04', total: 1500000, count: 42 },
      { period: '2026-03', total: 980000, count: 31 },
    ]

    it('calls GET /analytics/revenue with default period (month)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: revenueData } })

      const result = await analyticsService.getRevenue()

      expect(mockGet).toHaveBeenCalledWith('/analytics/revenue', { params: { period: 'month' } })
      expect(result).toEqual(revenueData)
    })

    it('calls GET /analytics/revenue with custom period (week)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: revenueData } })

      await analyticsService.getRevenue('week')

      expect(mockGet).toHaveBeenCalledWith('/analytics/revenue', { params: { period: 'week' } })
    })

    it('calls GET /analytics/revenue with custom period (year)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [] } })

      await analyticsService.getRevenue('year')

      expect(mockGet).toHaveBeenCalledWith('/analytics/revenue', { params: { period: 'year' } })
    })

    it('returns empty array when no data', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [] } })

      const result = await analyticsService.getRevenue('month')

      expect(result).toEqual([])
    })
  })

  // ── getTopProducts ─────────────────────────────────────────────────────────

  describe('getTopProducts', () => {
    const topProductsData = [
      { productId: 'prod-1', name: 'Thiof', totalQty: 500, totalRevenue: 1750000 },
      { productId: 'prod-2', name: 'Capitaine', totalQty: 200, totalRevenue: 600000 },
    ]

    it('calls GET /analytics/top-products with default limit (10)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: topProductsData } })

      const result = await analyticsService.getTopProducts()

      expect(mockGet).toHaveBeenCalledWith('/analytics/top-products', { params: { limit: 10 } })
      expect(result).toEqual(topProductsData)
    })

    it('calls GET /analytics/top-products with custom limit', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: topProductsData } })

      await analyticsService.getTopProducts(5)

      expect(mockGet).toHaveBeenCalledWith('/analytics/top-products', { params: { limit: 5 } })
    })

    it('returns products sorted by revenue (as returned by API)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: topProductsData } })

      const result = await analyticsService.getTopProducts(2)

      expect(result[0].name).toBe('Thiof')
      expect(result[0].totalRevenue).toBeGreaterThan(result[1].totalRevenue)
    })
  })

  // ── getStockAlerts ─────────────────────────────────────────────────────────

  describe('getStockAlerts', () => {
    const stockAlertsData = [
      { id: 'prod-1', name: 'Thiof', unit: 'kg', stock: '8.5', lowStockThreshold: '10' },
      { id: 'prod-2', name: 'Crevettes', unit: 'kg', stock: '2.0', lowStockThreshold: '5' },
    ]

    it('calls GET /analytics/stock-alerts with no params', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: stockAlertsData } })

      const result = await analyticsService.getStockAlerts()

      expect(mockGet).toHaveBeenCalledWith('/analytics/stock-alerts')
      expect(result).toEqual(stockAlertsData)
      expect(result).toHaveLength(2)
    })

    it('returns empty array when all stocks are ok', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [] } })

      const result = await analyticsService.getStockAlerts()

      expect(result).toEqual([])
    })

    it('stock values are returned as strings (for Decimal precision)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: stockAlertsData } })

      const result = await analyticsService.getStockAlerts()

      expect(typeof result[0].stock).toBe('string')
      expect(typeof result[0].lowStockThreshold).toBe('string')
    })
  })
})
