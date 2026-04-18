'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle2, XCircle, ShoppingCart } from 'lucide-react';

export interface TransactionPreviewData {
  type: 'SALE' | 'PURCHASE' | 'REFUND';
  customerName?: string;
  items: {
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }[];
  totalAmount: number;
  currency?: string;
}

interface TransactionPreviewProps {
  data: TransactionPreviewData;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  SALE: 'Vente',
  PURCHASE: 'Achat',
  REFUND: 'Remboursement',
};

export function TransactionPreview({
  data,
  onConfirm,
  onCancel,
  isLoading,
}: TransactionPreviewProps) {
  const currency = data.currency ?? 'XOF';

  return (
    <Card className="max-w-sm border-primary/30 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShoppingCart className="h-4 w-4 text-primary" />
          Confirmer la transaction
          <Badge variant="outline" className="ml-auto">
            {TYPE_LABELS[data.type] ?? data.type}
          </Badge>
        </CardTitle>
        {data.customerName && (
          <p className="text-xs text-muted-foreground">Client : {data.customerName}</p>
        )}
      </CardHeader>

      <CardContent className="pb-3">
        <div className="space-y-1">
          {data.items.map((item, i) => (
            <div key={i} className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {item.productName} × {item.quantity}
              </span>
              <span className="font-medium">
                {item.subtotal.toLocaleString('fr-FR')} {currency}
              </span>
            </div>
          ))}
          <div className="border-t pt-1 flex items-center justify-between text-sm font-semibold">
            <span>Total</span>
            <span>
              {data.totalAmount.toLocaleString('fr-FR')} {currency}
            </span>
          </div>
        </div>
      </CardContent>

      <CardFooter className="flex gap-2 pt-0">
        <Button
          size="sm"
          className="flex-1"
          onClick={onConfirm}
          disabled={isLoading}
        >
          <CheckCircle2 className="mr-1 h-3 w-3" />
          {isLoading ? 'Enregistrement...' : 'Confirmer'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
          disabled={isLoading}
        >
          <XCircle className="mr-1 h-3 w-3" />
          Annuler
        </Button>
      </CardFooter>
    </Card>
  );
}
