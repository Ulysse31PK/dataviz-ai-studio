/**
 * chatService — Vitest unit tests
 *
 * Tests createConversation, listConversations, getMessages,
 * sendMessage, and getStreamUrl.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import apiClient from '@/lib/api'
import { chatService } from '@/services/chat.service'
import type { Conversation, Message } from '@/services/chat.service'

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)

// ── Fixtures ────────────────────────────────────────────────────────────────

const baseConversation: Conversation = {
  id: 'conv-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  title: 'Analyse des ventes avril',
  createdAt: '2026-04-19T08:00:00.000Z',
  updatedAt: '2026-04-19T08:30:00.000Z',
}

const baseMessage: Message = {
  id: 'msg-1',
  conversationId: baseConversation.id,
  role: 'USER',
  content: 'Vendu 20kg de thiof à 3500 FCFA/kg',
  createdAt: '2026-04-19T08:00:00.000Z',
}

const assistantMessage: Message = {
  id: 'msg-2',
  conversationId: baseConversation.id,
  role: 'ASSISTANT',
  content: 'Vente enregistrée : 70 000 XOF. Réf. TX-2026-000042.',
  inputTokens: 350,
  outputTokens: 45,
  model: 'claude-sonnet-4-6',
  createdAt: '2026-04-19T08:00:05.000Z',
}

describe('chatService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ── createConversation ─────────────────────────────────────────────────────

  describe('createConversation', () => {
    it('calls POST /chat/conversations with title', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: baseConversation } })

      const result = await chatService.createConversation('Analyse des ventes avril')

      expect(mockPost).toHaveBeenCalledWith('/chat/conversations', {
        title: 'Analyse des ventes avril',
      })
      expect(result.id).toBe(baseConversation.id)
      expect(result.title).toBe('Analyse des ventes avril')
    })

    it('calls POST /chat/conversations with undefined title', async () => {
      mockPost.mockResolvedValueOnce({ data: { data: { ...baseConversation, title: null } } })

      const result = await chatService.createConversation()

      expect(mockPost).toHaveBeenCalledWith('/chat/conversations', { title: undefined })
      expect(result.title).toBeNull()
    })
  })

  // ── listConversations ──────────────────────────────────────────────────────

  describe('listConversations', () => {
    it('calls GET /chat/conversations', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [baseConversation] } })

      const result = await chatService.listConversations()

      expect(mockGet).toHaveBeenCalledWith('/chat/conversations')
      expect(result).toHaveLength(1)
      expect(result[0].id).toBe(baseConversation.id)
    })

    it('returns empty array when no conversations', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [] } })

      const result = await chatService.listConversations()

      expect(result).toEqual([])
    })
  })

  // ── getMessages ────────────────────────────────────────────────────────────

  describe('getMessages', () => {
    it('calls GET /chat/conversations/:id/messages', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [baseMessage, assistantMessage] } })

      const result = await chatService.getMessages(baseConversation.id)

      expect(mockGet).toHaveBeenCalledWith(
        `/chat/conversations/${baseConversation.id}/messages`,
      )
      expect(result).toHaveLength(2)
    })

    it('returns messages with role and content', async () => {
      mockGet.mockResolvedValueOnce({ data: { data: [baseMessage, assistantMessage] } })

      const result = await chatService.getMessages(baseConversation.id)

      expect(result[0].role).toBe('USER')
      expect(result[0].content).toBe('Vendu 20kg de thiof à 3500 FCFA/kg')
      expect(result[1].role).toBe('ASSISTANT')
      expect(result[1].inputTokens).toBe(350)
      expect(result[1].model).toBe('claude-sonnet-4-6')
    })
  })

  // ── sendMessage ────────────────────────────────────────────────────────────

  describe('sendMessage', () => {
    it('calls POST /chat/conversations/:id/messages with content', async () => {
      const responseData = {
        response: 'Vente enregistrée : 70 000 XOF.',
        inputTokens: 350,
        outputTokens: 45,
      }
      mockPost.mockResolvedValueOnce({ data: { data: responseData } })

      const result = await chatService.sendMessage(
        baseConversation.id,
        'Vendu 20kg de thiof à 3500 FCFA/kg',
      )

      expect(mockPost).toHaveBeenCalledWith(
        `/chat/conversations/${baseConversation.id}/messages`,
        { content: 'Vendu 20kg de thiof à 3500 FCFA/kg' },
      )
      expect(result.response).toBe('Vente enregistrée : 70 000 XOF.')
      expect(result.inputTokens).toBe(350)
      expect(result.outputTokens).toBe(45)
    })

    it('returns response with token counts for cost tracking', async () => {
      mockPost.mockResolvedValueOnce({
        data: {
          data: {
            response: 'Bonjour !',
            inputTokens: 100,
            outputTokens: 10,
          },
        },
      })

      const result = await chatService.sendMessage(baseConversation.id, 'Bonjour')

      expect(typeof result.inputTokens).toBe('number')
      expect(typeof result.outputTokens).toBe('number')
    })
  })

  // ── getStreamUrl ───────────────────────────────────────────────────────────

  describe('getStreamUrl', () => {
    it('returns the proxy SSE stream URL', () => {
      const url = chatService.getStreamUrl(baseConversation.id)

      expect(url).toBe(
        `/api/proxy/chat/conversations/${baseConversation.id}/messages/stream`,
      )
    })

    it('includes the conversation id in the URL', () => {
      const customId = 'conv-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      const url = chatService.getStreamUrl(customId)

      expect(url).toContain(customId)
    })
  })
})
