'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { DataTable } from '@/components/common/data-table/data-table';
import { DataTableColumnHeader } from '@/components/common/data-table/data-table-column-header';
import { Gate } from '@/components/common/gate';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import apiClient from '@/lib/api';

interface User {
  id: string;
  name: string;
  email: string;
  roles: string[];
  createdAt: string;
}

const columns: ColumnDef<User>[] = [
  {
    accessorKey: 'name',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Nom" />
    ),
  },
  {
    accessorKey: 'email',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Email" />
    ),
  },
  {
    accessorKey: 'roles',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Rôles" />
    ),
    cell: ({ row }) => {
      const roles = row.getValue<string[]>('roles');
      return (
        <div className="flex gap-1 flex-wrap">
          {roles.map((r) => (
            <Badge key={r} variant="outline">{r}</Badge>
          ))}
        </div>
      );
    },
  },
  {
    accessorKey: 'createdAt',
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Créé le" />
    ),
    cell: ({ row }) =>
      new Date(row.getValue<string>('createdAt')).toLocaleDateString('fr-FR'),
  },
];

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const { user } = useAuth();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['users'],
    queryFn: () =>
      apiClient
        .get<{ success: boolean; data: User[] }>('/users')
        .then((r) => r.data.data),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {t('welcome', { name: user?.name ?? '...' })}
        </h1>
      </div>

      <Gate allow="ADMIN" fallback={null}>
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="text-primary">{t('adminSection')}</CardTitle>
            <CardDescription>{t('adminDescription')}</CardDescription>
          </CardHeader>
        </Card>
      </Gate>

      <Card>
        <CardHeader>
          <CardTitle>{t('demoTable')}</CardTitle>
          <CardDescription>{t('demoDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : isError ? (
            <p className="text-sm text-destructive">
              Impossible de charger les utilisateurs.
            </p>
          ) : (
            <DataTable
              columns={columns}
              data={data ?? []}
              searchKey="name"
              searchPlaceholder="Rechercher un utilisateur..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
