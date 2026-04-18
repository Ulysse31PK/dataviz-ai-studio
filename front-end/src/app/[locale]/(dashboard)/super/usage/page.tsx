'use client';

import { Gate } from '@/components/common/gate';
import { DataTable } from '@/components/common/data-table/data-table';
import { DataTableColumnHeader } from '@/components/common/data-table/data-table-column-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import apiClient from '@/lib/api';
import type { ColumnDef } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';

interface TenantUsage {
  tenantId: string;
  tenantName: string;
  plan: string;
  messageCount: number;
  month: string;
}

const columns: ColumnDef<TenantUsage>[] = [
  {
    accessorKey: 'tenantName',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Tenant" />,
  },
  {
    accessorKey: 'plan',
    header: 'Plan',
  },
  {
    accessorKey: 'month',
    header: 'Mois',
  },
  {
    accessorKey: 'messageCount',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Messages IA" />,
    cell: ({ row }) => Number(row.getValue('messageCount')).toLocaleString('fr-FR'),
  },
];

function UsageContent() {
  const { data, isLoading } = useQuery({
    queryKey: ['super-usage'],
    queryFn: async () => {
      const { data } = await apiClient.get('/tenants/usage');
      return (data.data ?? []) as TenantUsage[];
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Consommation API</h1>
        <p className="text-muted-foreground">Utilisation de l&apos;IA par tenant ce mois-ci</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Utilisation mensuelle
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : (
            <DataTable
              columns={columns}
              data={data ?? []}
              searchKey="tenantName"
              searchPlaceholder="Rechercher un tenant..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SuperUsagePage() {
  return (
    <Gate
      allow="SUPER_ADMIN"
      fallback={
        <div className="flex h-64 items-center justify-center">
          <p className="text-destructive">Accès refusé — rôle super_admin requis</p>
        </div>
      }
    >
      <UsageContent />
    </Gate>
  );
}
