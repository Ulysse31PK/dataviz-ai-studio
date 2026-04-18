'use client';

import { DataTable } from '@/components/common/data-table/data-table';
import { DataTableColumnHeader } from '@/components/common/data-table/data-table-column-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Product, productsService } from '@/services/products.service';
import type { ColumnDef } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Package } from 'lucide-react';

const columns: ColumnDef<Product>[] = [
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Nom" />,
  },
  {
    accessorKey: 'sku',
    header: 'SKU',
    cell: ({ row }) => row.getValue('sku') ?? '—',
  },
  {
    accessorKey: 'unit',
    header: 'Unité',
  },
  {
    accessorKey: 'unitPrice',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Prix unitaire" />,
    cell: ({ row }) => {
      const price = Number(row.getValue('unitPrice'));
      return `${price.toLocaleString('fr-FR')} XOF`;
    },
  },
  {
    accessorKey: 'stock',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Stock" />,
    cell: ({ row }) => {
      const product = row.original;
      const stock = product.stock;
      const threshold = product.lowStockThreshold;
      if (stock === null) return '—';
      const isLow = threshold !== null && stock <= threshold;
      return (
        <div className="flex items-center gap-2">
          <span>{Number(stock).toLocaleString('fr-FR')}</span>
          {isLow && <AlertTriangle className="h-4 w-4 text-destructive" />}
        </div>
      );
    },
  },
  {
    accessorKey: 'category',
    header: 'Catégorie',
    cell: ({ row }) => row.getValue('category') ?? '—',
  },
  {
    accessorKey: 'isActive',
    header: 'Statut',
    cell: ({ row }) => (
      <Badge variant={row.getValue('isActive') ? 'default' : 'secondary'}>
        {row.getValue('isActive') ? 'Actif' : 'Inactif'}
      </Badge>
    ),
  },
];

export default function ProductsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => productsService.list({ limit: 100 }),
  });

  const lowStockCount = data?.products.filter(
    (p) => p.stock !== null && p.lowStockThreshold !== null && p.stock <= p.lowStockThreshold,
  ).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Catalogue produits</h1>
          <p className="text-muted-foreground">Gérez votre catalogue de produits</p>
        </div>
      </div>

      {lowStockCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {lowStockCount} produit{lowStockCount > 1 ? 's' : ''} en stock bas
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Produits ({data?.total ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : (
            <DataTable
              columns={columns}
              data={data?.products ?? []}
              searchKey="name"
              searchPlaceholder="Rechercher un produit..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
