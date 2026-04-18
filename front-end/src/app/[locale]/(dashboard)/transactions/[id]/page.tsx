'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useRouter } from '@/i18n/navigation';
import { transactionsService } from '@/services/transactions.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, User, XCircle } from 'lucide-react';
import Link from 'next/link';
import { use } from 'react';

const TYPE_LABELS: Record<string, string> = {
  SALE: 'Vente',
  PURCHASE: 'Achat',
  REFUND: 'Remboursement',
};

const STATUS_VARIANTS: Record<string, 'default' | 'secondary' | 'destructive'> = {
  CONFIRMED: 'default',
  DRAFT: 'secondary',
  CANCELLED: 'destructive',
};

export default function TransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const router = useRouter();

  const { data: tx, isLoading, isError } = useQuery({
    queryKey: ['transactions', id],
    queryFn: () => transactionsService.get(id),
  });

  const cancelMutation = useApiMutation({
    mutationFn: () => transactionsService.cancel(id),
    successMessage: 'Transaction annulée',
    errorMessage: 'Impossible d\'annuler la transaction',
    invalidateKeys: [['transactions']],
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions', id] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </div>
    );
  }

  if (isError || !tx) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-3">
        <p className="text-sm text-destructive">Transaction introuvable.</p>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/transactions">← Retour</Link>
        </Button>
      </div>
    );
  }

  const total = Number(tx.totalAmount);

  return (
    <div className="space-y-6">
      {/* Back + header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/transactions">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold">{tx.reference}</h1>
          <p className="text-sm text-muted-foreground">
            {new Date(tx.occurredAt).toLocaleDateString('fr-FR', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Badge variant="outline">{TYPE_LABELS[tx.type] ?? tx.type}</Badge>
          <Badge variant={STATUS_VARIANTS[tx.status] ?? 'secondary'}>
            {tx.status === 'CONFIRMED' ? 'Confirmé' : tx.status === 'CANCELLED' ? 'Annulé' : 'Brouillon'}
          </Badge>
          {tx.createdByAgent ? (
            <Badge variant="secondary" className="gap-1">
              <Bot className="h-3 w-3" /> IA
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1">
              <User className="h-3 w-3" /> Manuel
            </Badge>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Items table */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Articles</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produit</TableHead>
                  <TableHead className="text-right">Qté</TableHead>
                  <TableHead className="text-right">Prix unit.</TableHead>
                  <TableHead className="text-right">Sous-total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tx.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <span className="font-medium">{item.product?.name ?? item.productId}</span>
                      {item.product?.unit && (
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({item.product.unit})
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {Number(item.quantity).toLocaleString('fr-FR')}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {Number(item.unitPrice).toLocaleString('fr-FR')} XOF
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {Number(item.subtotal).toLocaleString('fr-FR')} XOF
                    </TableCell>
                  </TableRow>
                ))}
                {/* Total row */}
                <TableRow className="border-t-2 font-bold">
                  <TableCell colSpan={3} className="text-right">
                    Total
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {total.toLocaleString('fr-FR')} XOF
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Meta card */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Détails</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {tx.customer && (
                <div>
                  <p className="text-muted-foreground">Client</p>
                  <p className="font-medium">{tx.customer.name}</p>
                </div>
              )}
              {tx.paymentMethod && (
                <div>
                  <p className="text-muted-foreground">Paiement</p>
                  <p className="font-medium">{tx.paymentMethod}</p>
                </div>
              )}
              <div>
                <p className="text-muted-foreground">Créé le</p>
                <p className="font-medium">
                  {new Date(tx.createdAt).toLocaleDateString('fr-FR')}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Total</p>
                <p className="text-lg font-bold">{total.toLocaleString('fr-FR')} XOF</p>
              </div>
            </CardContent>
          </Card>

          {/* Actions */}
          {tx.status === 'CONFIRMED' && (
            <Button
              variant="destructive"
              className="w-full gap-2"
              onClick={() => cancelMutation.mutate(undefined)}
              disabled={cancelMutation.isPending}
            >
              <XCircle className="h-4 w-4" />
              {cancelMutation.isPending ? 'Annulation…' : 'Annuler la transaction'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
