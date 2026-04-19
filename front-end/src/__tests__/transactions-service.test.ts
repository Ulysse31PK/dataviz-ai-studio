/**
 * transactionsService — Vitest unit tests
 *
 * Verifies the service sends correct HTTP calls and maps responses.
 * The `list`, `get`, and `cancel` methods are all tested.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mock apiClient ──────────────────────────────────────────────────────────
vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { transactionsService } from '@/services/transactions.service'
import type { Transaction } from '@/services/transactions.service'

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)

// ── Fixtures ────────────────────────────────────────────────────────────────

const baseTransaction: Transaction = {
  id: 'txn-aaaa-aaaa-aaaa',
  reference: 'TX-2026-000001',
  type: 'SALE',
  status: 'CONFIRMED',
  customerId: 'cust-1',
  customer: { id: 'cust-1', name: 'Restaurant Dakar' },
  items: [
    {
      id: 'item-1',
      productId: 'prod-1',
      product: { id: 'prod-1', name: 'Thiof', unit: 'kg' },
      quantity: 5,
      unitPrice: 3500,
      subtotal: 17500,
    },
  ],
  totalAmount: 17500,
  paymentMethod: 'CASH',
  occurredAt: '2026-04-19T10:00:00.000Z',
  createdByAgent: false,
  createdAt: '2026-04-19T10:00:00.000Z',
}

const listResponse = {
  data: {
    data: {
      transactions: [baseTransaction],
      total: 1,
      page: 1,
      limit: 20,
    },
  },
}

describe('transactionsService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── list ───────────────────────────────────────────────────────────────────

  describe('list', () => {
    it('calls GET /transactions with no filter by default', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      const result = await transactionsService.list()

      expect(mockGet).toHaveBeenCalledWith('/transactions', { params: {} })
      expect(result.transactions).toHaveLength(1)
      expect(result.total).toBe(1)
    })

    it('passes filter params to the API', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await transactionsService.list({ type: 'SALE', status: 'CONFIRMED', page: 2, limit: 10 })

      expect(mockGet).toHaveBeenCalledWith('/transactions', {
        params: { type: 'SALE', status: 'CONFIRMED', page: 2, limit: 10 },
      })
    })

    it('passes date range filters (from/to)', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await transactionsService.list({ from: '2026-04-01', to: '2026-04-30' })

      expect(mockGet).toHaveBeenCalledWith('/transactions', {
        params: { from: '2026-04-01', to: '2026-04-30' },
      })
    })

    it('passes customerId filter', async () => {
      mockGet.mockResolvedValueOnce(listResponse)

      await transactionsService.list({ customerId: 'cust-1' })

      expect(mockGet).toHaveBeenCalledWith('/transactions', {
        params: { customerId: 'cust-1' },
      })
    })

    it('returns correct pagination metadata', async () => {
      mockGet.mockResolvedValueOnce({
        data: {
          data: { transactions: [], total: 100, page: 3, limit: 20 },
        },
      })

      const result = await transactionsService.list({ page: 3, limit: 20 })

      expect(result.page).toBe(3)
      expect(result.limit).toBe(20)
      expect(result.total).toBe(100)
    })
  })

  // ── get ────────────────────────────────────────────────────────────────────

  describe('get', () => {
    it('calls GET /transactions/:id', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseTransaction } })

      const result = await transactionsService.get('txn-aaaa-aaaa-aaaa')

      expect(mockGet).toHaveBeenCalledWith('/transactions/txn-aaaa-aaaa-aaaa')
      expect(result).toEqual(baseTransaction)
    })

    it('returns transaction with items and customer populated', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseTransaction } })

      const result = await transactionsService.get(baseTransaction.id)

      expect(result.items).toHaveLength(1)
      expect(result.items[0].product.name).toBe('Thiof')
      expect(result.customer?.name).toBe('Restaurant Dakar')
    })

    it('returns the reference correctly', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseTransaction } })

      const result = await transactionsService.get(baseTransaction.id)

      expect(result.reference).toBe('TX-2026-000001')
      expect(result.type).toBe('SALE')
      expect(result.status).toBe('CONFIRMED')
    })
  })

  // ── cancel ─────────────────────────────────────────────────────────────────

  describe('cancel', () => {
    const cancelledTransaction: Transaction = {
      ...baseTransaction,
      status: 'CANCELLED',
    }

    it('calls POST /transactions/:id/cancel', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: cancelledTransaction } })

      const result = await transactionsService.cancel('txn-aaaa-aaaa-aaaa')

      expect(mockPost).toHaveBeenCalledWith('/transactions/txn-aaaa-aaaa-aaaa/cancel')
      expect(result.status).toBe('CANCELLED')
    })

    it('returns the cancelled transaction with updated status', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: cancelledTransaction } })

      const result = await transactionsService.cancel(baseTransaction.id)

      expect(result.id).toBe(baseTransaction.id)
      expect(result.reference).toBe('TX-2026-000001')
      expect(result.status).toBe('CANCELLED')
    })
  })
})
