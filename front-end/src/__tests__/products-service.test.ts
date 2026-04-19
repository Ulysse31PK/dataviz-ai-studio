/**
 * productsService — Vitest unit tests
 *
 * Tests for list (with filters), get, create, update, remove.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { productsService } from '@/services/products.service'
import type { Product } from '@/services/products.service'

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)
const mockPatch = vi.mocked(apiClient.patch)
const mockDelete = vi.mocked(apiClient.delete)

// ── Fixtures ────────────────────────────────────────────────────────────────

const baseProduct: Product = {
  id: 'prod-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Thiof',
  sku: 'THIOF-001',
  unit: 'kg',
  unitPrice: 3500,
  stock: 50,
  lowStockThreshold: 10,
  category: 'POISSON',
  isActive: true,
  createdAt: '2026-04-01T00:00:00.000Z',
}

const listResponse = {
  data: {
    data: { products: [baseProduct], total: 1, page: 1, limit: 20 },
  },
}

describe('productsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── list ───────────────────────────────────────────────────────────────────

  describe('list', () => {
    it('calls GET /products with empty params by default', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      const result = await productsService.list()

      expect(mockGet).toHaveBeenCalledWith('/products', { params: {} })
      expect(result.products).toHaveLength(1)
      expect(result.total).toBe(1)
    })

    it('passes search filter', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await productsService.list({ search: 'thiof' })

      expect(mockGet).toHaveBeenCalledWith('/products', { params: { search: 'thiof' } })
    })

    it('passes lowStock=true filter for low-stock alerts', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await productsService.list({ lowStock: true })

      expect(mockGet).toHaveBeenCalledWith('/products', { params: { lowStock: true } })
    })

    it('passes category filter', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await productsService.list({ category: 'POISSON' })

      expect(mockGet).toHaveBeenCalledWith('/products', { params: { category: 'POISSON' } })
    })

    it('returns correct pagination data', async () => {
      mockGet.mockResolvedValueOnce({
        data: { data: { products: [], total: 50, page: 2, limit: 10 } },
      })

      const result = await productsService.list({ page: 2, limit: 10 })

      expect(result.page).toBe(2)
      expect(result.limit).toBe(10)
      expect(result.total).toBe(50)
    })
  })

  // ── get ────────────────────────────────────────────────────────────────────

  describe('get', () => {
    it('calls GET /products/:id', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseProduct } })

      const result = await productsService.get(baseProduct.id)

      expect(mockGet).toHaveBeenCalledWith(`/products/${baseProduct.id}`)
      expect(result.name).toBe('Thiof')
      expect(result.unitPrice).toBe(3500)
    })

    it('returns product with stock info', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseProduct } })

      const result = await productsService.get(baseProduct.id)

      expect(result.stock).toBe(50)
      expect(result.lowStockThreshold).toBe(10)
    })
  })

  // ── create ─────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('calls POST /products with payload', async () => {
      const newProduct = { ...baseProduct, id: 'new-id' }
      mockPost.mockResolvedValueOnce({ data: { data: newProduct } })

      const payload = { name: 'Thiof', unit: 'kg', unitPrice: 3500, stock: 50 }
      const result = await productsService.create(payload)

      expect(mockPost).toHaveBeenCalledWith('/products', payload)
      expect(result.id).toBe('new-id')
    })
  })

  // ── update ─────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('calls PATCH /products/:id with partial payload', async () => {
      const updated = { ...baseProduct, name: 'Grand Thiof' }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await productsService.update(baseProduct.id, { name: 'Grand Thiof' })

      expect(mockPatch).toHaveBeenCalledWith(`/products/${baseProduct.id}`, { name: 'Grand Thiof' })
      expect(result.name).toBe('Grand Thiof')
    })

    it('can update stock', async () => {
      const updated = { ...baseProduct, stock: 75 }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await productsService.update(baseProduct.id, { stock: 75 })

      expect(result.stock).toBe(75)
    })
  })

  // ── remove ─────────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('calls DELETE /products/:id', async () => {
      mockDelete.mockResolvedValueOnce({ data: {} })

      await productsService.remove(baseProduct.id)

      expect(mockDelete).toHaveBeenCalledWith(`/products/${baseProduct.id}`)
    })

    it('returns void (no data expected)', async () => {
      mockDelete.mockResolvedValueOnce({ data: {} })

      const result = await productsService.remove(baseProduct.id)

      expect(result).toBeUndefined()
    })
  })
})
