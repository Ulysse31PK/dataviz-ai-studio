'use client';

import { Gate } from '@/components/common/gate';
import { DataTable } from '@/components/common/data-table/data-table';
import { DataTableColumnHeader } from '@/components/common/data-table/data-table-column-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import apiClient from '@/lib/api';
import type { ColumnDef } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';

interface SubscriptionRow {
  id: string;
  tenantName: string;
  plan: 'TRIAL' | 'BASIC' | 'PRO' | 'ENTERPRISE';
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  currentPeriodEnd: string;
  trialEndsAt: string | null;
}

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  TRIAL: 'secondary',
  ACTIVE: 'default',
  PAST_DUE: 'destructive',
  SUSPENDED: 'destructive',
  CANCELLED: 'destructive',
};

const PLAN_PRICE: Record<string, string> = {
  TRIAL: '0 XOF',
  BASIC: '25 000 XOF',
  PRO: '50 000 XOF',
  ENTERPRISE: 'Sur devis',
};

const columns: ColumnDef<SubscriptionRow>[] = [
  {
    accessorKey: 'tenantName',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Tenant" />,
  },
  {
    accessorKey: 'plan',
    header: 'Plan',
    cell: ({ row }) => (
      <span className="font-medium">{row.getValue('plan')}</span>
    ),
  },
  {
    id: 'price',
    header: 'Prix / mois',
    cell: ({ row }) => PLAN_PRICE[row.original.plan] ?? '—',
  },
  {
    accessorKey: 'status',
    header: 'Statut',
    cell: ({ row }) => {
      const status = row.getValue<string>('status');
      return <Badge variant={STATUS_VARIANT[status] ?? 'secondary'}>{status}</Badge>;
    },
  },
  {
    accessorKey: 'currentPeriodEnd',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Fin de période" />,
    cell: ({ row }) =>
      new Date(row.getValue('currentPeriodEnd')).toLocaleDateString('fr-FR'),
  },
];

function SubscriptionsContent() {
  const { data, isLoading } = useQuery({
    queryKey: ['super-subscriptions'],
    queryFn: async () => {
      const { data } = await apiClient.get('/tenants/subscriptions');
      return (data.data ?? []) as SubscriptionRow[];
    },
  });

  const rows = data ?? [];
  const mrr = rows
    .filter((r) => r.status === 'ACTIVE')
    .reduce((sum, r) => {
      const prices: Record<string, number> = { BASIC: 25000, PRO: 50000 };
      return sum + (prices[r.plan] ?? 0);
    }, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Abonnements</h1>
        <p className="text-muted-foreground">Vue globale des abonnements et MRR</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">MRR</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{mrr.toLocaleString('fr-FR')} XOF</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Actifs</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {rows.filter((r) => r.status === 'ACTIVE').length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">En essai</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {rows.filter((r) => r.status === 'TRIAL').length}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Tous les abonnements ({rows.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              searchKey="tenantName"
              searchPlaceholder="Rechercher un tenant..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SuperSubscriptionsPage() {
  return (
    <Gate
      allow="SUPER_ADMIN"
      fallback={
        <div className="flex h-64 items-center justify-center">
          <p className="text-destructive">Accès refusé — rôle super_admin requis</p>
        </div>
      }
    >
      <SubscriptionsContent />
    </Gate>
  );
}
