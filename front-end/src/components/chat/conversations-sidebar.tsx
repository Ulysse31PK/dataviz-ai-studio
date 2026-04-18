'use client';

import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { chatService, Conversation } from '@/services/chat.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquarePlus, MessagesSquare } from 'lucide-react';
import { useLocale } from 'next-intl';
import { useRouter, usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function ConversationsSidebar() {
  const router = useRouter();
  const locale = useLocale();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: chatService.listConversations,
  });

  const createMutation = useMutation({
    mutationFn: () => chatService.createConversation(),
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      router.push(`/${locale}/chat/${conv.id}`);
    },
  });

  return (
    <div className="flex h-full w-64 shrink-0 flex-col border-r bg-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <MessagesSquare className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Conversations</span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => createMutation.mutate()}
          disabled={createMutation.isPending}
          title="Nouvelle conversation"
        >
          <MessageSquarePlus className="h-4 w-4" />
        </Button>
      </div>

      {/* List */}
      <ScrollArea className="flex-1">
        {isLoading ? (
          <div className="space-y-2 p-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <MessagesSquare className="mb-2 h-8 w-8 text-muted-foreground/50" />
            <p className="text-xs text-muted-foreground">Aucune conversation</p>
          </div>
        ) : (
          <div className="space-y-0.5 p-2">
            {conversations.map((conv: Conversation) => {
              const isActive = pathname.includes(conv.id);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => router.push(`/${locale}/chat/${conv.id}`)}
                  className={cn(
                    'w-full rounded-md px-3 py-2 text-left text-sm transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <p className="truncate font-medium leading-tight">
                    {conv.title ??
                      `Conv. du ${new Date(conv.createdAt).toLocaleDateString('fr-FR')}`}
                  </p>
                  <p className="mt-0.5 truncate text-xs opacity-60">
                    {new Date(conv.updatedAt).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
