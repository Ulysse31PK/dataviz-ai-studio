import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Gate } from '@/components/common/gate'

// Mock du hook usePermissions
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: vi.fn(),
}))

import { usePermissions } from '@/hooks/use-permissions'

const mockUsePermissions = vi.mocked(usePermissions)

function setupPermissions(roles: string[]) {
  mockUsePermissions.mockReturnValue({
    roles,
    hasRole: (role: string) => roles.includes(role),
    hasAnyRole: (r: string[]) => r.some((role) => roles.includes(role)),
    hasAllRoles: (r: string[]) => r.every((role) => roles.includes(role)),
    isAdmin: roles.includes('admin'),
    isSuperAdmin: roles.includes('super_admin'),
  })
}

describe('Gate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('prop allow (rôle unique)', () => {
    it('affiche les enfants si l\'utilisateur a le rôle requis', () => {
      setupPermissions(['admin'])
      render(
        <Gate allow='admin'>
          <span>Contenu admin</span>
        </Gate>,
      )
      expect(screen.getByText('Contenu admin')).toBeInTheDocument()
    })

    it('n\'affiche rien si l\'utilisateur n\'a pas le rôle requis', () => {
      setupPermissions(['user'])
      render(
        <Gate allow='admin'>
          <span>Contenu admin</span>
        </Gate>,
      )
      expect(screen.queryByText('Contenu admin')).not.toBeInTheDocument()
    })

    it('affiche le fallback si l\'utilisateur n\'a pas le rôle requis', () => {
      setupPermissions(['user'])
      render(
        <Gate allow='admin' fallback={<span>Accès refusé</span>}>
          <span>Contenu admin</span>
        </Gate>,
      )
      expect(screen.queryByText('Contenu admin')).not.toBeInTheDocument()
      expect(screen.getByText('Accès refusé')).toBeInTheDocument()
    })

    it('n\'affiche rien (pas de fallback) si le fallback n\'est pas fourni', () => {
      setupPermissions([])
      const { container } = render(
        <Gate allow='admin'>
          <span>Contenu admin</span>
        </Gate>,
      )
      expect(container).toBeEmptyDOMElement()
    })
  })

  describe('prop allowAny (liste de rôles)', () => {
    it('affiche les enfants si l\'utilisateur a au moins un des rôles', () => {
      setupPermissions(['user'])
      render(
        <Gate allowAny={['admin', 'user']}>
          <span>Contenu visible</span>
        </Gate>,
      )
      expect(screen.getByText('Contenu visible')).toBeInTheDocument()
    })

    it('affiche les enfants si l\'utilisateur a le rôle admin dans allowAny', () => {
      setupPermissions(['admin'])
      render(
        <Gate allowAny={['admin', 'super_admin']}>
          <span>Contenu admin ou super_admin</span>
        </Gate>,
      )
      expect(screen.getByText('Contenu admin ou super_admin')).toBeInTheDocument()
    })

    it('n\'affiche rien si l\'utilisateur n\'a aucun des rôles', () => {
      setupPermissions(['user'])
      render(
        <Gate allowAny={['admin', 'super_admin']}>
          <span>Contenu protégé</span>
        </Gate>,
      )
      expect(screen.queryByText('Contenu protégé')).not.toBeInTheDocument()
    })

    it('affiche le fallback si l\'utilisateur n\'a aucun des rôles', () => {
      setupPermissions([])
      render(
        <Gate allowAny={['admin', 'super_admin']} fallback={<p>Non autorisé</p>}>
          <span>Contenu protégé</span>
        </Gate>,
      )
      expect(screen.getByText('Non autorisé')).toBeInTheDocument()
      expect(screen.queryByText('Contenu protégé')).not.toBeInTheDocument()
    })

    it('affiche les enfants si allowAny est un tableau vide (pas de restriction active)', () => {
      setupPermissions(['admin'])
      render(
        <Gate allowAny={[]}>
          <span>Contenu</span>
        </Gate>,
      )
      // allowAny vide → condition `allowAny && allowAny.length > 0` est fausse
      // → hasAccess = true (pas de restriction active)
      expect(screen.getByText('Contenu')).toBeInTheDocument()
    })
  })

  describe('sans prop allow ni allowAny', () => {
    it('affiche toujours les enfants si aucune restriction n\'est définie', () => {
      setupPermissions([])
      render(
        <Gate>
          <span>Contenu sans restriction</span>
        </Gate>,
      )
      expect(screen.getByText('Contenu sans restriction')).toBeInTheDocument()
    })
  })

  describe('utilisateur sans rôle', () => {
    it('n\'affiche pas le contenu protégé par rôle', () => {
      setupPermissions([])
      render(
        <Gate allow='admin'>
          <span>Admin seulement</span>
        </Gate>,
      )
      expect(screen.queryByText('Admin seulement')).not.toBeInTheDocument()
    })

    it('n\'affiche pas le contenu protégé par allowAny', () => {
      setupPermissions([])
      render(
        <Gate allowAny={['admin', 'super_admin']}>
          <span>Admin ou super_admin</span>
        </Gate>,
      )
      expect(screen.queryByText('Admin ou super_admin')).not.toBeInTheDocument()
    })
  })
})
