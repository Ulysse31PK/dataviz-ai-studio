import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// ── Mocks ────────────────────────────────────────────────────────────────────

const mockPush = vi.fn()
const mockSignIn = vi.fn()
const mockToastError = vi.fn()
const mockToastSuccess = vi.fn()

vi.mock('next-auth/react', () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
}))

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}))

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: (k: string) => (k === 'callbackUrl' ? null : null) }),
}))

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}))

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}))

// ── Tests ─────────────────────────────────────────────────────────────────────

import LoginPage from '@/app/[locale]/(auth)/login/page'

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── Rendu initial ──────────────────────────────────────────────────────────

  describe('rendu initial', () => {
    it('affiche le formulaire email + mot de passe', () => {
      render(<LoginPage />)
      expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument()
      // password field n'a pas de role text — chercher par type
      expect(document.querySelector('input[type="password"]')).toBeInTheDocument()
    })

    it('affiche le bouton de connexion', () => {
      render(<LoginPage />)
      expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument()
    })

    it('le bouton est activé par défaut (pas de chargement)', () => {
      render(<LoginPage />)
      expect(screen.getByRole('button', { name: /login/i })).not.toBeDisabled()
    })
  })

  // ── Soumission réussie ────────────────────────────────────────────────────

  describe('soumission réussie', () => {
    it('redirige vers /dashboard après un login sans erreur', async () => {
      mockSignIn.mockResolvedValue({ error: null, code: null })
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenCalledWith('credentials', {
          email: 'test@example.com',
          password: 'password123',
          redirect: false,
        })
        expect(mockPush).toHaveBeenCalledWith('/dashboard')
      })
    })
  })

  // ── Gestion d'erreur ──────────────────────────────────────────────────────

  describe('gestion des erreurs', () => {
    it('affiche un toast d\'erreur si signIn retourne une erreur', async () => {
      mockSignIn.mockResolvedValue({ error: 'CredentialsSignin', code: null })
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'bad@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'wrongpass')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith('loginError')
        expect(mockPush).not.toHaveBeenCalled()
      })
    })

    it('affiche un toast d\'erreur si signIn lance une exception', async () => {
      mockSignIn.mockRejectedValue(new Error('Network error'))
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith('loginError')
      })
    })

    it('affiche un toast pour admin_2fa_required', async () => {
      mockSignIn.mockResolvedValue({ error: 'CallbackRouteError', code: 'admin_2fa_required' })
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'admin@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'AdminPass1!')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          expect.stringContaining('2FA est obligatoire'),
        )
        expect(mockPush).not.toHaveBeenCalled()
      })
    })
  })

  // ── Flux 2FA ──────────────────────────────────────────────────────────────

  describe('flux 2FA', () => {
    it('passe à l\'étape TOTP si signIn retourne code 2fa_pending', async () => {
      mockSignIn.mockResolvedValue({ error: 'CallbackRouteError', code: '2fa_pending' })
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ token: 'two-fa-pending-token' }),
        }),
      )
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(screen.getByText('Vérification en deux étapes')).toBeInTheDocument()
        expect(screen.getByPlaceholderText('000000')).toBeInTheDocument()
      })
    })

    it('affiche un toast si la récupération du token 2FA échoue', async () => {
      mockSignIn.mockResolvedValue({ error: 'CallbackRouteError', code: '2fa_pending' })
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({ ok: false }),
      )
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          expect.stringContaining('Session 2FA expirée'),
        )
        // Reste sur l'étape login
        expect(screen.queryByText('Vérification en deux étapes')).not.toBeInTheDocument()
      })
    })

    it('redirige après validation du code TOTP', async () => {
      // Étape 1 : login → 2FA
      mockSignIn
        .mockResolvedValueOnce({ error: 'CallbackRouteError', code: '2fa_pending' })
        .mockResolvedValueOnce({ error: null, code: null })
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ token: 'two-fa-pending-token' }),
        }),
      )
      const user = userEvent.setup()
      render(<LoginPage />)

      // Remplir et soumettre le formulaire login
      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      // Attendre le passage à l'étape 2FA
      await waitFor(() => {
        expect(screen.getByPlaceholderText('000000')).toBeInTheDocument()
      })

      // Étape 2 : saisir le code TOTP et valider
      await user.type(screen.getByPlaceholderText('000000'), '123456')
      await user.click(screen.getByRole('button', { name: /vérifier/i }))

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenLastCalledWith('credentials', {
          twoFactorToken: 'two-fa-pending-token',
          totpCode: '123456',
          redirect: false,
        })
        expect(mockPush).toHaveBeenCalledWith('/dashboard')
      })
    })

    it('affiche un toast si le code TOTP est invalide', async () => {
      mockSignIn
        .mockResolvedValueOnce({ error: 'CallbackRouteError', code: '2fa_pending' })
        .mockResolvedValueOnce({ error: 'CredentialsSignin', code: null })
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ token: 'two-fa-pending-token' }),
        }),
      )
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(screen.getByPlaceholderText('000000')).toBeInTheDocument()
      })

      await user.type(screen.getByPlaceholderText('000000'), '000000')
      await user.click(screen.getByRole('button', { name: /vérifier/i }))

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith(
          expect.stringContaining('Code invalide'),
        )
        expect(mockPush).not.toHaveBeenCalled()
      })
    })

    it('revient au formulaire login via le bouton "Retour"', async () => {
      mockSignIn.mockResolvedValueOnce({ error: 'CallbackRouteError', code: '2fa_pending' })
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ token: 'two-fa-pending-token' }),
        }),
      )
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(screen.getByText('Retour à la connexion')).toBeInTheDocument()
      })

      await user.click(screen.getByText('Retour à la connexion'))

      expect(screen.getByRole('textbox', { name: /email/i })).toBeInTheDocument()
      expect(screen.queryByText('Vérification en deux étapes')).not.toBeInTheDocument()
    })
  })

  // ── Sanitisation du callbackUrl (open redirect) ───────────────────────────

  describe('getSafeCallbackPath — protection open redirect', () => {
    it('redirige vers /dashboard si callbackUrl est absent', async () => {
      mockSignIn.mockResolvedValue({ error: null, code: null })
      const user = userEvent.setup()
      render(<LoginPage />)

      await user.type(screen.getByRole('textbox', { name: /email/i }), 'test@example.com')
      await user.type(document.querySelector('input[type="password"]')!, 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/dashboard')
      })
    })
  })
})
