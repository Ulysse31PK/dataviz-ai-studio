'use client';

import { useEffect, useRef, useState } from 'react';
import { Bot, Loader2 } from 'lucide-react';
import { ToolCallCard, ToolCallInfo } from './tool-call-card';

interface StreamChunk {
  type: 'text' | 'tool_start' | 'tool_end' | 'done' | 'error';
  content?: string;
  toolName?: string;
  toolResult?: string;
  error?: string;
}

interface ChatStreamProps {
  streamUrl: string;
  /** Called when the full stream is done (with the final assistant text) */
  onDone: (text: string) => void;
  onError?: (err: string) => void;
}

/**
 * Renders an in-progress SSE stream from the NestJS @Sse() endpoint.
 * Shows partial text as it arrives, plus ToolCallCards for tool use.
 */
export function ChatStream({ streamUrl, onDone, onError }: ChatStreamProps) {
  const [text, setText] = useState('');
  const [tools, setTools] = useState<ToolCallInfo[]>([]);
  const [isDone, setIsDone] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const fullTextRef = useRef('');

  useEffect(() => {
    // SSE goes through the Next.js proxy which injects the auth token server-side
    const es = new EventSource(streamUrl);
    eventSourceRef.current = es;

    es.addEventListener('message', (event) => {
      try {
        const chunk: StreamChunk = JSON.parse(event.data);

        if (chunk.type === 'text' && chunk.content) {
          fullTextRef.current += chunk.content;
          setText(fullTextRef.current);
        }

        if (chunk.type === 'tool_start' && chunk.toolName) {
          setTools((prev) => [
            ...prev,
            { name: chunk.toolName!, status: 'running' },
          ]);
        }

        if (chunk.type === 'tool_end' && chunk.toolName) {
          setTools((prev) =>
            prev.map((t) =>
              t.name === chunk.toolName
                ? { ...t, status: 'done', result: chunk.toolResult }
                : t,
            ),
          );
        }

        if (chunk.type === 'done') {
          setIsDone(true);
          es.close();
          onDone(fullTextRef.current);
        }

        if (chunk.type === 'error') {
          es.close();
          onError?.(chunk.error ?? 'Erreur inconnue');
        }
      } catch {
        // Ignore malformed chunks
      }
    });

    es.onerror = () => {
      es.close();
      if (!isDone) {
        onError?.('Connexion au stream interrompue');
      }
    };

    return () => {
      es.close();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamUrl]);

  if (isDone) return null;

  return (
    <div className="flex gap-3 max-w-3xl mr-auto">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
      <div className="space-y-2">
        {/* Tool call cards */}
        {tools.map((tool, i) => (
          <ToolCallCard key={`${tool.name}-${i}`} tool={tool} />
        ))}

        {/* Partial text */}
        {text && (
          <div className="rounded-2xl rounded-tl-sm bg-muted px-4 py-2 text-sm leading-relaxed">
            <p className="whitespace-pre-wrap">{text}</p>
            <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-foreground/60 animate-pulse rounded-sm" />
          </div>
        )}

        {/* Waiting state — no text yet */}
        {!text && tools.length === 0 && (
          <div className="rounded-2xl rounded-tl-sm bg-muted px-4 py-2 text-sm">
            <span className="animate-pulse text-muted-foreground">En train de réfléchir...</span>
          </div>
        )}
      </div>
    </div>
  );
}
