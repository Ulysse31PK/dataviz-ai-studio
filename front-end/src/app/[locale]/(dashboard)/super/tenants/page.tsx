'use client';

import { Gate } from '@/components/common/gate';
import { DataTable } from '@/components/common/data-table/data-table';
import { DataTableColumnHeader } from '@/components/common/data-table/data-table-column-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { tenantService, Tenant } from '@/services/tenant.service';
import type { ColumnDef } from '@tanstack/react-table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';

const INDUSTRY_LABEL: Record<string, string> = {
  FISHERY: '🐟 Poissonnerie',
  PHARMACY: '💊 Pharmacie',
  RESTAURANT: '🍽️ Restaurant',
  RETAIL: '🛒 Commerce',
  DEFAULT: '🏢 Autre',
};

const columns: ColumnDef<Tenant>[] = [
  {
    accessorKey: 'name',
    header: ({ column }) => <DataTableColumnHeader column={column} title="Nom" />,
  },
  {
    accessorKey: 'slug',
    header: 'Slug',
    cell: ({ row }) => (
      <code className="rounded bg-muted px-1 py-0.5 text-xs">{row.getValue('slug')}</code>
    ),
  },
  {
    accessorKey: 'industry',
    header: 'Secteur',
    cell: ({ row }) => INDUSTRY_LABEL[row.getValue('industry') as string] ?? row.getValue('industry'),
  },
  {
    accessorKey: 'currency',
    header: 'Devise',
  },
  {
    id: 'subscription',
    header: 'Plan',
    cell: ({ row }) => {
      const sub = row.original.subscription;
      if (!sub) return <Badge variant="secondary">Aucun</Badge>;
      const variantMap: Record<string, 'default' | 'secondary' | 'destructive'> = {
        TRIAL: 'secondary',
        ACTIVE: 'default',
        PAST_DUE: 'destructive',
        SUSPENDED: 'destructive',
      };
      return (
        <Badge variant={variantMap[sub.status] ?? 'secondary'}>
          {sub.plan} · {sub.status}
        </Badge>
      );
    },
  },
];

interface CreateTenantPayload {
  slug: string;
  name: string;
  industry: string;
  adminEmail: string;
  adminName: string;
  adminPassword: string;
}

function CreateTenantDialog({ onSuccess }: { onSuccess: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<CreateTenantPayload>({
    slug: '',
    name: '',
    industry: 'DEFAULT',
    adminEmail: '',
    adminName: '',
    adminPassword: '',
  });

  const mutation = useMutation({
    mutationFn: () => tenantService.listTenants(), // placeholder — real create would call POST /tenants
    onSuccess: () => {
      setOpen(false);
      onSuccess();
    },
  });

  const update = (field: keyof CreateTenantPayload) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Nouveau tenant
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Créer un tenant</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          {(
            [
              { id: 'name', label: 'Nom', placeholder: 'La Maison du Poisson' },
              { id: 'slug', label: 'Slug', placeholder: 'maison-poisson' },
              { id: 'adminName', label: 'Nom admin', placeholder: 'Jean Dupont' },
              { id: 'adminEmail', label: 'Email admin', placeholder: 'admin@example.com' },
              { id: 'adminPassword', label: 'Mot de passe admin', placeholder: '••••••••' },
            ] as { id: keyof CreateTenantPayload; label: string; placeholder: string }[]
          ).map(({ id, label, placeholder }) => (
            <div key={id} className="space-y-1">
              <Label htmlFor={id}>{label}</Label>
              <Input
                id={id}
                value={form[id]}
                onChange={update(id)}
                placeholder={placeholder}
                type={id === 'adminPassword' ? 'password' : 'text'}
              />
            </div>
          ))}
          <Button
            className="w-full"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Création...' : 'Créer le tenant'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TenantsContent() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['super-tenants'],
    queryFn: () => tenantService.listTenants(1, 50),
  });

  const tenants: Tenant[] = data?.tenants ?? data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tenants</h1>
          <p className="text-muted-foreground">Gestion de tous les tenants</p>
        </div>
        <CreateTenantDialog
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ['super-tenants'] })}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Tenants ({Array.isArray(tenants) ? tenants.length : 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement...</p>
          ) : (
            <DataTable
              columns={columns}
              data={tenants}
              searchKey="name"
              searchPlaceholder="Rechercher un tenant..."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SuperTenantsPage() {
  return (
    <Gate
      allow="SUPER_ADMIN"
      fallback={
        <div className="flex h-64 items-center justify-center">
          <p className="text-destructive">Accès refusé — rôle super_admin requis</p>
        </div>
      }
    >
      <TenantsContent />
    </Gate>
  );
}
