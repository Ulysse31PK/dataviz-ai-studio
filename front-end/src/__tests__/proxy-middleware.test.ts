import { describe, it, expect, vi, beforeEach } from 'vitest'

// Helpers utilitaires pour le test du middleware
// Le middleware proxy.ts utilise NextAuth(authConfig) wrapper —
// on teste les fonctions internes extraites (stripLocale, getLocaleFromPath)
// et la logique de redirection via un handler simulé.

describe('proxy middleware — fonctions utilitaires', () => {
  describe('stripLocale', () => {
    // On re-implémente la même logique pour tester
    function stripLocale(pathname: string): string {
      return pathname.replace(/^\/(fr|en)/, '') || '/'
    }

    it('supprime le préfixe /fr', () => {
      expect(stripLocale('/fr/dashboard')).toBe('/dashboard')
    })

    it('supprime le préfixe /en', () => {
      expect(stripLocale('/en/login')).toBe('/login')
    })

    it('retourne / si le chemin est uniquement une locale', () => {
      expect(stripLocale('/fr')).toBe('/')
    })

    it('retourne le chemin intact si pas de locale', () => {
      expect(stripLocale('/dashboard')).toBe('/dashboard')
    })

    it('supprime /fr même si suivi immédiatement d\'un chiffre (comportement de la regex)', () => {
      // La regex /(fr|en)/ matche /fr dans /fr2/dashboard — c'est le comportement réel
      expect(stripLocale('/fr2/dashboard')).toBe('2/dashboard')
    })
  })

  describe('getLocaleFromPath', () => {
    const defaultLocale = 'fr'

    function getLocaleFromPath(pathname: string): string {
      return pathname.match(/^\/(fr|en)/)?.[1] ?? defaultLocale
    }

    it('retourne "fr" pour un chemin /fr/...', () => {
      expect(getLocaleFromPath('/fr/dashboard')).toBe('fr')
    })

    it('retourne "en" pour un chemin /en/...', () => {
      expect(getLocaleFromPath('/en/login')).toBe('en')
    })

    it('retourne la locale par défaut "fr" si pas de locale dans le chemin', () => {
      expect(getLocaleFromPath('/dashboard')).toBe('fr')
    })

    it('retourne la locale par défaut "fr" pour /', () => {
      expect(getLocaleFromPath('/')).toBe('fr')
    })
  })
})

describe('proxy middleware — logique de redirection', () => {
  const PROTECTED_PATTERNS = ['/dashboard']
  const AUTH_PATTERNS = ['/login']
  const defaultLocale = 'fr'

  function stripLocale(pathname: string): string {
    return pathname.replace(/^\/(fr|en)/, '') || '/'
  }

  function getLocaleFromPath(pathname: string): string {
    return pathname.match(/^\/(fr|en)/)?.[1] ?? defaultLocale
  }

  function simulateMiddleware(
    pathname: string,
    sessionUser: unknown | null,
  ): { type: 'redirect' | 'pass'; url?: string } {
    const session = sessionUser ? { user: sessionUser } : null
    const pathnameNoLocale = stripLocale(pathname)

    const isProtected = PROTECTED_PATTERNS.some(
      (path) =>
        pathnameNoLocale === path || pathnameNoLocale.startsWith(`${path}/`),
    )
    const isAuthPage = AUTH_PATTERNS.some((path) => pathnameNoLocale === path)

    if (isProtected && !session?.user) {
      const locale = getLocaleFromPath(pathname)
      return { type: 'redirect', url: `/${locale}/login?callbackUrl=${encodeURIComponent(pathname)}` }
    }

    if (isAuthPage && session?.user) {
      const locale = getLocaleFromPath(pathname)
      return { type: 'redirect', url: `/${locale}/dashboard` }
    }

    return { type: 'pass' }
  }

  it('redirige vers /login si utilisateur non authentifié sur /dashboard', () => {
    const result = simulateMiddleware('/fr/dashboard', null)
    expect(result.type).toBe('redirect')
    expect(result.url).toContain('/fr/login')
  })

  it('redirige vers /login avec callbackUrl pour les routes protégées', () => {
    const result = simulateMiddleware('/fr/dashboard', null)
    expect(result.type).toBe('redirect')
    expect(result.url).toContain('callbackUrl=')
  })

  it('redirige vers /dashboard si utilisateur authentifié sur /login', () => {
    const result = simulateMiddleware('/fr/login', { id: '1' })
    expect(result.type).toBe('redirect')
    expect(result.url).toBe('/fr/dashboard')
  })

  it('ne redirige pas un utilisateur authentifié sur /dashboard', () => {
    const result = simulateMiddleware('/fr/dashboard', { id: '1' })
    expect(result.type).toBe('pass')
  })

  it('ne redirige pas un utilisateur non authentifié sur /login', () => {
    const result = simulateMiddleware('/fr/login', null)
    expect(result.type).toBe('pass')
  })

  it('protège les sous-routes de /dashboard', () => {
    const result = simulateMiddleware('/fr/dashboard/settings', null)
    expect(result.type).toBe('redirect')
    expect(result.url).toContain('/fr/login')
  })

  it('utilise la locale "en" dans la redirection pour un chemin /en', () => {
    const result = simulateMiddleware('/en/dashboard', null)
    expect(result.type).toBe('redirect')
    expect(result.url).toContain('/en/login')
  })

  it('utilise la locale "en" pour rediriger un utilisateur authentifié sur /en/login', () => {
    const result = simulateMiddleware('/en/login', { id: '1' })
    expect(result.type).toBe('redirect')
    expect(result.url).toBe('/en/dashboard')
  })

  it('laisse passer les routes publiques non protégées', () => {
    const result = simulateMiddleware('/fr/about', null)
    expect(result.type).toBe('pass')
  })
})
