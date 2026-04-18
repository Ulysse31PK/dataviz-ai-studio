import apiClient from '@/lib/api';

export interface Conversation {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT' | 'TOOL' | 'SYSTEM';
  content: string;
  toolCalls?: unknown;
  toolResults?: unknown;
  inputTokens?: number;
  outputTokens?: number;
  model?: string;
  createdAt: string;
}

export const chatService = {
  async createConversation(title?: string): Promise<Conversation> {
    const { data } = await apiClient.post('/chat/conversations', { title });
    return data.data;
  },

  async listConversations(): Promise<Conversation[]> {
    const { data } = await apiClient.get('/chat/conversations');
    return data.data;
  },

  async getMessages(conversationId: string): Promise<Message[]> {
    const { data } = await apiClient.get(`/chat/conversations/${conversationId}/messages`);
    return data.data;
  },

  async sendMessage(conversationId: string, content: string) {
    const { data } = await apiClient.post(
      `/chat/conversations/${conversationId}/messages`,
      { content },
    );
    return data.data as { response: string; inputTokens: number; outputTokens: number };
  },

  getStreamUrl(conversationId: string): string {
    return `/api/proxy/chat/conversations/${conversationId}/messages/stream`;
  },
};
