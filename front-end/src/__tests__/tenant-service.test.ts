/**
 * tenantService — Vitest unit tests
 *
 * Tests getMyTenant, updateBranding, listTenants.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { tenantService } from '@/services/tenant.service'
import type { Tenant } from '@/services/tenant.service'

const mockGet = vi.mocked(apiClient.get)
const mockPatch = vi.mocked(apiClient.patch)

// ── Fixtures ────────────────────────────────────────────────────────────────

const baseTenant: Tenant = {
  id: 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  slug: 'maison-poisson',
  name: 'La Maison du Poisson',
  industry: 'FISHERY',
  currency: 'XOF',
  timezone: 'Africa/Dakar',
  logoUrl: null,
  primaryColor: '#0072ff',
  subscription: {
    plan: 'TRIAL',
    status: 'TRIAL',
    trialEndsAt: '2026-05-03T00:00:00.000Z',
    currentPeriodEnd: '2026-05-03T00:00:00.000Z',
  },
}

const tenant2: Tenant = {
  ...baseTenant,
  id: 'tenant-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  slug: 'pharmacie-centrale',
  name: 'Pharmacie Centrale',
  industry: 'PHARMACY',
  subscription: null,
}

describe('tenantService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── getMyTenant ────────────────────────────────────────────────────────────

  describe('getMyTenant', () => {
    it('calls GET /tenants/me', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseTenant } })

      const result = await tenantService.getMyTenant()

      expect(mockGet).toHaveBeenCalledWith('/tenants/me')
      expect(result.id).toBe(baseTenant.id)
      expect(result.slug).toBe('maison-poisson')
    })

    it('returns tenant with subscription info', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: baseTenant } })

      const result = await tenantService.getMyTenant()

      expect(result.subscription?.plan).toBe('TRIAL')
      expect(result.subscription?.status).toBe('TRIAL')
      expect(result.currency).toBe('XOF')
    })

    it('returns tenant with null subscription', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: tenant2 } })

      const result = await tenantService.getMyTenant()

      expect(result.subscription).toBeNull()
    })
  })

  // ── updateBranding ─────────────────────────────────────────────────────────

  describe('updateBranding', () => {
    it('calls PATCH /tenants/me with branding payload', async () => {
      const updated = { ...baseTenant, name: 'La Grande Maison du Poisson' }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await tenantService.updateBranding({ name: 'La Grande Maison du Poisson' })

      expect(mockPatch).toHaveBeenCalledWith('/tenants/me', {
        name: 'La Grande Maison du Poisson',
      })
      expect(result.name).toBe('La Grande Maison du Poisson')
    })

    it('can update primaryColor and currency', async () => {
      const updated = { ...baseTenant, primaryColor: '#ff6600', currency: 'EUR' }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await tenantService.updateBranding({
        primaryColor: '#ff6600',
        currency: 'EUR',
      })

      expect(mockPatch).toHaveBeenCalledWith('/tenants/me', {
        primaryColor: '#ff6600',
        currency: 'EUR',
      })
      expect(result.primaryColor).toBe('#ff6600')
      expect(result.currency).toBe('EUR')
    })

    it('can update logoUrl', async () => {
      const logoUrl = 'https://storage.dataviz.studio/logos/maison-poisson.png'
      const updated = { ...baseTenant, logoUrl }
      mockPatch.mockResolvedValueOnce({ data: { data: updated } })

      const result = await tenantService.updateBranding({ logoUrl })

      expect(result.logoUrl).toBe(logoUrl)
    })
  })

  // ── listTenants ────────────────────────────────────────────────────────────

  describe('listTenants', () => {
    const listData = {
      tenants: [baseTenant, tenant2],
      total: 2,
      page: 1,
      limit: 20,
    }

    it('calls GET /tenants with default pagination (page=1, limit=20)', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: listData } })

      const result = await tenantService.listTenants()

      expect(mockGet).toHaveBeenCalledWith('/tenants', { params: { page: 1, limit: 20 } })
      expect(result.tenants).toHaveLength(2)
    })

    it('passes custom pagination params', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: { ...listData, page: 2, limit: 10 } } })

      await tenantService.listTenants(2, 10)

      expect(mockGet).toHaveBeenCalledWith('/tenants', { params: { page: 2, limit: 10 } })
    })

    it('returns tenant list with correct slugs', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: listData } })

      const result = await tenantService.listTenants()

      expect(result.tenants[0].slug).toBe('maison-poisson')
      expect(result.tenants[1].slug).toBe('pharmacie-centrale')
    })
  })
})
