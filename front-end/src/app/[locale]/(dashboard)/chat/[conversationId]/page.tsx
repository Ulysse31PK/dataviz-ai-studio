'use client';

import { ChatStream } from '@/components/chat/chat-stream';
import { MessageBubble } from '@/components/chat/message-bubble';
import { SuggestedPrompts } from '@/components/chat/suggested-prompts';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { chatService, Message } from '@/services/chat.service';
import { tenantService } from '@/services/tenant.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export default function ConversationPage({
  params,
}: {
  params: { conversationId: string };
}) {
  const { conversationId } = params;
  const queryClient = useQueryClient();
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: tenant } = useQuery({
    queryKey: ['tenant'],
    queryFn: tenantService.getMyTenant,
  });

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => chatService.getMessages(conversationId),
  });

  const sendMutation = useMutation({
    mutationFn: (content: string) => chatService.sendMessage(conversationId, content),
    onMutate: async (content) => {
      const optimistic: Message = {
        id: 'pending-' + Date.now(),
        conversationId,
        role: 'USER',
        content,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(
        ['messages', conversationId],
        (old: Message[] = []) => [...old, optimistic],
      );
      setStreamUrl(chatService.getStreamUrl(conversationId));
      setIsStreaming(true);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const handleSend = () => {
    const content = input.trim();
    if (!content || sendMutation.isPending || isStreaming) return;
    setInput('');
    sendMutation.mutate(content);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleStreamDone = () => {
    setIsStreaming(false);
    setStreamUrl(null);
    queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
  };

  const visibleMessages = messages.filter((m) => m.role !== 'SYSTEM');

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center gap-3 pb-4 border-b shrink-0">
        <div>
          <h1 className="font-semibold">{tenant?.name ?? 'Assistant IA'}</h1>
          <p className="text-xs text-muted-foreground">
            {tenant?.industry ?? ''} · {tenant?.currency ?? 'XOF'}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {isLoading ? (
          <div className="flex justify-center text-muted-foreground text-sm">
            Chargement...
          </div>
        ) : visibleMessages.length === 0 && !isStreaming ? (
          <div className="flex flex-col items-center justify-center h-full space-y-6">
            <div className="text-center">
              <p className="text-lg font-medium">Bonjour ! Je suis votre assistant IA</p>
              <p className="text-sm text-muted-foreground">
                Dites-moi ce que vous avez vendu ou posez une question sur vos données
              </p>
            </div>
            <SuggestedPrompts
              industry={tenant?.industry ?? 'DEFAULT'}
              onSelect={(p) => setInput(p)}
            />
          </div>
        ) : (
          <>
            {visibleMessages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {isStreaming && streamUrl && (
              <ChatStream
                streamUrl={streamUrl}
                onDone={handleStreamDone}
                onError={handleStreamDone}
              />
            )}

            {sendMutation.isPending && !isStreaming && (
              <div className="flex gap-3 max-w-3xl mr-auto">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <div className="rounded-2xl rounded-tl-sm bg-muted px-4 py-2 text-sm">
                  <span className="animate-pulse">En train de réfléchir...</span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Input */}
      <div className="border-t pt-4 space-y-2 shrink-0">
        {visibleMessages.length === 0 && input === '' && !isStreaming && (
          <SuggestedPrompts
            industry={tenant?.industry ?? 'DEFAULT'}
            onSelect={(p) => setInput(p)}
          />
        )}
        <div className="flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tapez votre message... (Entrée pour envoyer)"
            className="min-h-[60px] max-h-[200px] resize-none"
            disabled={sendMutation.isPending || isStreaming}
          />
          <Button
            onClick={handleSend}
            disabled={!input.trim() || sendMutation.isPending || isStreaming}
            className="h-auto"
          >
            {sendMutation.isPending || isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
