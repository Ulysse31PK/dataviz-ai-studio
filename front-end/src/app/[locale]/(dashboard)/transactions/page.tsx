'use client';

import { DataTable } from '@/components/common/data-table/data-table';
import { DataTableColumnHeader } from '@/components/common/data-table/data-table-column-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Transaction, transactionsService } from '@/services/transactions.service';
import type { ColumnDef } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp } from 'lucide-react';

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

const columns: ColumnDef<Transaction>[] = [
  {
    accessorKey: 'reference',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Référence" />,
  },
  {
    accessorKey: 'occurredAt',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) =>
      new Date(row.getValue('occurredAt')).toLocaleDateString('fr-FR'),
  },
  {
    accessorKey: 'type',
    header: 'Type',
    cell: ({ row }) => (
      <Badge variant="outline">{TYPE_LABELS[row.getValue('type') as string] ?? row.getValue('type')}</Badge>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Statut',
    cell: ({ row }) => {
      const status = row.getValue<string>('status');
      return (
        <Badge variant={STATUS_VARIANTS[status] ?? 'secondary'}>
          {status === 'CONFIRMED' ? 'Confirmé' : status === 'CANCELLED' ? 'Annulé' : 'Brouillon'}
        </Badge>
      );
    },
  },
  {
    id: 'customer',
    header: 'Client',
    cell: ({ row }) => row.original.customer?.name ?? '—',
  },
  {
    accessorKey: 'totalAmount',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Montant" />,
    cell: ({ row }) => {
      const amount = Number(row.getValue('totalAmount'));
      return `${amount.toLocaleString('fr-FR')} XOF`;
    },
  },
  {
    accessorKey: 'createdByAgent',
    header: 'Source',
    cell: ({ row }) => (
      <Badge variant={row.getValue('createdByAgent') ? 'secondary' : 'outline'}>
        {row.getValue('createdByAgent') ? '🤖 IA' : '👤 Manuel'}
      </Badge>
    ),
  },
];

export default function TransactionsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['transactions'],
    queryFn: () => transactionsService.list({ limit: 100 }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Transactions</h1>
        <p className="text-muted-foreground">Historique de toutes vos transactions</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowDownUp className="h-5 w-5" />
            Transactions ({data?.total ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : (
            <DataTable
              columns={columns}
              data={data?.transactions ?? []}
              searchKey="reference"
              searchPlaceholder="Rechercher une référence..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
