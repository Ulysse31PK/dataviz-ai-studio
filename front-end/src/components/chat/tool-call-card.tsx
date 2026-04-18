'use client';

import { cn } from '@/lib/utils';
import { CheckCircle2, Loader2, Search, BarChart3, ShoppingCart, FileText } from 'lucide-react';

export type ToolCallStatus = 'running' | 'done' | 'error';

export interface ToolCallInfo {
  name: string;
  status: ToolCallStatus;
  input?: Record<string, unknown>;
  result?: string;
}

const TOOL_LABELS: Record<string, { label: string; icon: React.ElementType }> = {
  search_product: { label: 'Recherche produit', icon: Search },
  search_customer: { label: 'Recherche client', icon: Search },
  create_transaction: { label: 'Création de vente', icon: ShoppingCart },
  query_transactions: { label: 'Consultation transactions', icon: FileText },
  get_analytics: { label: 'Analyse des données', icon: BarChart3 },
  generate_report: { label: 'Génération rapport PDF', icon: FileText },
};

interface ToolCallCardProps {
  tool: ToolCallInfo;
}

export function ToolCallCard({ tool }: ToolCallCardProps) {
  const meta = TOOL_LABELS[tool.name] ?? { label: tool.name, icon: Search };
  const Icon = meta.icon;

  return (
    <div className="my-1 flex max-w-xs items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs shadow-sm">
      <div
        className={cn(
          'flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
          tool.status === 'running' && 'bg-amber-100 text-amber-600',
          tool.status === 'done' && 'bg-green-100 text-green-600',
          tool.status === 'error' && 'bg-red-100 text-red-600',
        )}
      >
        {tool.status === 'running' ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Icon className="h-3 w-3" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{meta.label}</p>
        {tool.status === 'running' && (
          <p className="text-muted-foreground animate-pulse">En cours...</p>
        )}
        {tool.status === 'done' && tool.result && (
          <p className="text-muted-foreground truncate">{tool.result}</p>
        )}
        {tool.status === 'error' && (
          <p className="text-destructive">Erreur</p>
        )}
      </div>

      {tool.status === 'done' && (
        <CheckCircle2 className="h-3 w-3 shrink-0 text-green-600" />
      )}
    </div>
  );
}
