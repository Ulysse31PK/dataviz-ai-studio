import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { useApiMutation } from '@/hooks/use-api-mutation'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  },
}))

import { toast } from 'sonner'

const mockToast = vi.mocked(toast)

function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return {
    queryClient,
    wrapper: ({ children }: { children: React.ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children),
  }
}

describe('useApiMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('appelle toast.success avec le message fourni en cas de succès', async () => {
    const { wrapper } = makeWrapper()
    const mutationFn = vi.fn().mockResolvedValue({ ok: true })

    const { result } = renderHook(
      () =>
        useApiMutation({
          mutationFn,
          successMessage: 'Opération réussie',
        }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockToast.success).toHaveBeenCalledWith('Opération réussie')
    expect(mockToast.dismiss).toHaveBeenCalledWith('mutation-loading')
  })

  it("n'appelle pas toast.success si aucun successMessage n'est fourni", async () => {
    const { wrapper } = makeWrapper()
    const mutationFn = vi.fn().mockResolvedValue({ ok: true })

    const { result } = renderHook(
      () => useApiMutation({ mutationFn }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockToast.success).not.toHaveBeenCalled()
  })

  it('appelle toast.error avec le message fourni en cas d\'erreur', async () => {
    const { wrapper } = makeWrapper()
    const mutationFn = vi.fn().mockRejectedValue(new Error('Network error'))

    const { result } = renderHook(
      () =>
        useApiMutation({
          mutationFn,
          errorMessage: 'Échec de l\'opération',
        }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(mockToast.error).toHaveBeenCalledWith('Échec de l\'opération')
    expect(mockToast.dismiss).toHaveBeenCalledWith('mutation-loading')
  })

  it('extrait le message depuis data.error.message (format enveloppe backend)', async () => {
    const { wrapper } = makeWrapper()
    const axiosError = {
      response: { data: { success: false, error: { message: 'Token invalide', code: 'UNAUTHORIZED' } } },
    }
    const mutationFn = vi.fn().mockRejectedValue(axiosError)

    const { result } = renderHook(
      () => useApiMutation({ mutationFn }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(mockToast.error).toHaveBeenCalledWith('Token invalide')
  })

  it('fallback sur data.message si data.error absent', async () => {
    const { wrapper } = makeWrapper()
    const axiosError = {
      response: { data: { message: 'Erreur générique' } },
    }
    const mutationFn = vi.fn().mockRejectedValue(axiosError)

    const { result } = renderHook(
      () => useApiMutation({ mutationFn }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(mockToast.error).toHaveBeenCalledWith('Erreur générique')
  })

  it('utilise le message d\'erreur générique si pas de message Axios', async () => {
    const { wrapper } = makeWrapper()
    const mutationFn = vi.fn().mockRejectedValue({})

    const { result } = renderHook(
      () => useApiMutation({ mutationFn }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(mockToast.error).toHaveBeenCalledWith('Une erreur est survenue')
  })

  it('invalide les queries spécifiées après succès', async () => {
    const { wrapper, queryClient } = makeWrapper()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const mutationFn = vi.fn().mockResolvedValue({ ok: true })

    const { result } = renderHook(
      () =>
        useApiMutation({
          mutationFn,
          invalidateKeys: [['users'], ['roles']],
        }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).toHaveBeenCalledTimes(2)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['roles'] })
  })

  it("n'invalide aucune query si invalidateKeys absent", async () => {
    const { wrapper, queryClient } = makeWrapper()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const mutationFn = vi.fn().mockResolvedValue({ ok: true })

    const { result } = renderHook(
      () => useApiMutation({ mutationFn }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).not.toHaveBeenCalled()
  })

  it('appelle le callback onSuccess fourni après le traitement interne', async () => {
    const { wrapper } = makeWrapper()
    const mutationFn = vi.fn().mockResolvedValue({ id: 42 })
    const onSuccess = vi.fn()

    const { result } = renderHook(
      () =>
        useApiMutation({
          mutationFn,
          successMessage: 'Créé',
          onSuccess,
        }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(onSuccess).toHaveBeenCalledWith({ id: 42 }, undefined, undefined)
    // le toast interne a aussi été déclenché
    expect(mockToast.success).toHaveBeenCalledWith('Créé')
  })

  it('appelle le callback onError fourni après le traitement interne', async () => {
    const { wrapper } = makeWrapper()
    const mutationFn = vi.fn().mockRejectedValue(new Error('boom'))
    const onError = vi.fn()

    const { result } = renderHook(
      () =>
        useApiMutation({
          mutationFn,
          errorMessage: 'Échec',
          onError,
        }),
      { wrapper },
    )

    act(() => {
      result.current.mutate(undefined)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(onError).toHaveBeenCalledTimes(1)
    // le toast interne a aussi été déclenché
    expect(mockToast.error).toHaveBeenCalledWith('Échec')
  })
})
