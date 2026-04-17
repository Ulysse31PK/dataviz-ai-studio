import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { usePermissions } from '@/hooks/use-permissions'

// Mock next-auth/react
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(),
}))

import { useSession } from 'next-auth/react'

const mockUseSession = vi.mocked(useSession)

function mockSession(roles: string[]) {
  mockUseSession.mockReturnValue({
    data: { user: { roles }, expires: '' },
    status: 'authenticated',
    update: vi.fn(),
  })
}

function mockNoSession() {
  mockUseSession.mockReturnValue({
    data: null,
    status: 'unauthenticated',
    update: vi.fn(),
  })
}

describe('usePermissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('retourne des rôles vides si pas de session', () => {
    mockNoSession()
    const { result } = renderHook(() => usePermissions())
    expect(result.current.roles).toEqual([])
    expect(result.current.isAdmin).toBe(false)
    expect(result.current.isSuperAdmin).toBe(false)
  })

  it('retourne des rôles vides si session sans user.roles', () => {
    mockUseSession.mockReturnValue({
      data: { user: {}, expires: '' } as unknown as ReturnType<typeof useSession>['data'],
      status: 'authenticated',
      update: vi.fn(),
    })
    const { result } = renderHook(() => usePermissions())
    expect(result.current.roles).toEqual([])
  })

  it('isAdmin est vrai pour le rôle "admin"', () => {
    mockSession(['admin'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.isAdmin).toBe(true)
    expect(result.current.isSuperAdmin).toBe(false)
  })

  it('isSuperAdmin est vrai pour le rôle "super_admin"', () => {
    mockSession(['super_admin'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.isSuperAdmin).toBe(true)
    expect(result.current.isAdmin).toBe(false)
  })

  it('peut avoir plusieurs rôles simultanément', () => {
    mockSession(['admin', 'super_admin'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.isAdmin).toBe(true)
    expect(result.current.isSuperAdmin).toBe(true)
  })

  it('hasRole retourne vrai si le rôle est présent', () => {
    mockSession(['admin'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.hasRole('admin')).toBe(true)
    expect(result.current.hasRole('super_admin')).toBe(false)
  })

  it('hasRole retourne faux si le rôle est absent', () => {
    mockSession(['user'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.hasRole('admin')).toBe(false)
  })

  it('hasAnyRole retourne vrai si au moins un rôle correspond', () => {
    mockSession(['user'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.hasAnyRole(['admin', 'user'])).toBe(true)
    expect(result.current.hasAnyRole(['admin', 'super_admin'])).toBe(false)
  })

  it('hasAllRoles retourne vrai si tous les rôles sont présents', () => {
    mockSession(['admin', 'user'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.hasAllRoles(['admin', 'user'])).toBe(true)
    expect(result.current.hasAllRoles(['admin', 'super_admin'])).toBe(false)
  })

  it('hasAllRoles retourne faux si un seul rôle manque', () => {
    mockSession(['admin'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.hasAllRoles(['admin', 'user'])).toBe(false)
  })

  it('expose la liste complète des rôles', () => {
    mockSession(['admin', 'user', 'super_admin'])
    const { result } = renderHook(() => usePermissions())
    expect(result.current.roles).toEqual(['admin', 'user', 'super_admin'])
  })
})
