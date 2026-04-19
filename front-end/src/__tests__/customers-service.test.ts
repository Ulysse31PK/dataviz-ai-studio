/**
 * customersService — Vitest unit tests
 *
 * Tests list (with filters), get, create, update, remove.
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
import { customersService } from '@/services/customers.service'
import type { Customer } from '@/services/customers.service'

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)
const mockPatch = vi.mocked(apiClient.patch)
const mockDelete = vi.mocked(apiClient.delete)

// ── Fixtures ────────────────────────────────────────────────────────────────

const baseCustomer: Customer = {
  id: 'cust-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Restaurant Dakar',
  type: 'BUSINESS',
  email: 'contact@restaurant-dakar.sn',
  phone: '+221771234567',
  address: 'Rue 10, Dakar',
  isActive: true,
  createdAt: '2026-04-01T00:00:00.000Z',
}

const listResponse = {
  data: {
    data: { customers: [baseCustomer], total: 1 },
  },
}

describe('customersService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── list ───────────────────────────────────────────────────────────────────

  describe('list', () => {
    it('calls GET /customers with no params by default', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      const result = await customersService.list()

      expect(mockGet).toHaveBeenCalledWith('/customers', { params: undefined })
      expect(result.customers).toHaveLength(1)
      expect(result.total).toBe(1)
    })

    it('passes search filter', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await customersService.list({ search: 'restaurant' })

      expect(mockGet).toHaveBeenCalledWith('/customers', { params: { search: 'restaurant' } })
    })

    it('passes pagination params', async () => {
      mockGet.mockResolvedValueOnce({
        data: { data: { customers: [], total: 50 } },
      })

      await customersService.list({ page: 3, limit: 10 })

      expect(mockGet).toHaveBeenCalledWith('/customers', { params: { page: 3, limit: 10 } })
    })

    it('returns empty list when no customers', async () => {
      mockGet.mockResolvedValueOnce({
        data: { data: { customers: [], total: 0 } },
      })

      const result = await customersService.list()

      expect(result.customers).toEqual([])
      expect(result.total).toBe(0)
    })
  })

  // ── get ────────────────────────────────────────────────────────────────────

  describe('get', () => {
    it('calls GET /customers/:id', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseCustomer } })

      const result = await customersService.get(baseCustomer.id)

      expect(mockGet).toHaveBeenCalledWith(`/customers/${baseCustomer.id}`)
      expect(result.name).toBe('Restaurant Dakar')
      expect(result.type).toBe('BUSINESS')
    })

    it('returns all customer fields', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseCustomer } })

      const result = await customersService.get(baseCustomer.id)

      expect(result.email).toBe('contact@restaurant-dakar.sn')
      expect(result.phone).toBe('+221771234567')
      expect(result.isActive).toBe(true)
    })
  })

  // ── create ─────────────────────────────────────────────────────────────────

  describe('create', () => {
    it('calls POST /customers with payload', async () => {
      const newCustomer = { ...baseCustomer, id: 'new-id' }
      mockPost.mockResolvedValueOnce({ data: { data: newCustomer } })

      const payload = {
        name: 'Restaurant Dakar',
        type: 'BUSINESS' as const,
        email: 'contact@restaurant-dakar.sn',
        phone: '+221771234567',
      }
      const result = await customersService.create(payload)

      expect(mockPost).toHaveBeenCalledWith('/customers', payload)
      expect(result.id).toBe('new-id')
    })

    it('can create INDIVIDUAL customer with minimal payload', async () => {
      const individual: Customer = {
        ...baseCustomer,
        id: 'ind-1',
        name: 'Mamadou Diallo',
        type: 'INDIVIDUAL',
        email: null,
        phone: null,
        address: null,
      }
      mockPost.mockResolvedValueOnce({ data: { data: individual } })

      const result = await customersService.create({ name: 'Mamadou Diallo' })

      expect(result.type).toBe('INDIVIDUAL')
      expect(result.email).toBeNull()
    })
  })

  // ── update ─────────────────────────────────────────────────────────────────

  describe('update', () => {
    it('calls PATCH /customers/:id with partial payload', async () => {
      const updated = { ...baseCustomer, name: 'Le Grand Restaurant' }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await customersService.update(baseCustomer.id, { name: 'Le Grand Restaurant' })

      expect(mockPatch).toHaveBeenCalledWith(`/customers/${baseCustomer.id}`, {
        name: 'Le Grand Restaurant',
      })
      expect(result.name).toBe('Le Grand Restaurant')
    })

    it('can update phone number', async () => {
      const updated = { ...baseCustomer, phone: '+221779999999' }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await customersService.update(baseCustomer.id, { phone: '+221779999999' })

      expect(result.phone).toBe('+221779999999')
    })
  })

  // ── remove ─────────────────────────────────────────────────────────────────

  describe('remove', () => {
    it('calls DELETE /customers/:id', async () => {
      mockDelete.mockResolvedValueOnce({ data: {} })

      await customersService.remove(baseCustomer.id)

      expect(mockDelete).toHaveBeenCalledWith(`/customers/${baseCustomer.id}`)
    })

    it('returns void (no data expected)', async () => {
      mockDelete.mockResolvedValueOnce({ data: {} })

      const result = await customersService.remove(baseCustomer.id)

      expect(result).toBeUndefined()
    })
  })
})
