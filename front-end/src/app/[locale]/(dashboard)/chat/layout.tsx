import { ConversationsSidebar } from '@/components/chat/conversations-sidebar';

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full -m-6 overflow-hidden">
      <ConversationsSidebar />
      <div className="flex-1 overflow-hidden p-6">{children}</div>
    </div>
  );
}
