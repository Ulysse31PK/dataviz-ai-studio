'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { chatService, Conversation } from '@/services/chat.service';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageSquarePlus, MessagesSquare } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';

export default function ChatPage() {
  const router = useRouter();
  const locale = useLocale();
  const queryClient = useQueryClient();

  const { data: conversations, isLoading } = useQuery({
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Assistant IA</h1>
          <p className="text-muted-foreground">Gérez vos transactions par conversation naturelle</p>
        </div>
        <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
          <MessageSquarePlus className="mr-2 h-4 w-4" />
          Nouvelle conversation
        </Button>
      </div>

      {isLoading ? (
        <div className="text-muted-foreground text-sm">Chargement...</div>
      ) : !conversations?.length ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 space-y-4">
            <MessagesSquare className="h-12 w-12 text-muted-foreground" />
            <div className="text-center">
              <p className="font-medium">Aucune conversation</p>
              <p className="text-sm text-muted-foreground">
                Commencez une nouvelle conversation pour gérer vos ventes avec l&apos;IA
              </p>
            </div>
            <Button onClick={() => createMutation.mutate()}>
              Démarrer une conversation
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {conversations.map((conv: Conversation) => (
            <Card
              key={conv.id}
              className="cursor-pointer hover:bg-muted/50 transition-colors"
              onClick={() => router.push(`/${locale}/chat/${conv.id}`)}
            >
              <CardHeader className="py-3">
                <CardTitle className="text-base">
                  {conv.title ?? `Conversation du ${new Date(conv.createdAt).toLocaleDateString('fr-FR')}`}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Mise à jour {new Date(conv.updatedAt).toLocaleString('fr-FR')}
                </p>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
