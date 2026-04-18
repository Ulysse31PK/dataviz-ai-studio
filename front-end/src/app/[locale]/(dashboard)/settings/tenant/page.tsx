'use client';

import { Gate } from '@/components/common/gate';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { tenantService, UpdateTenantBrandingPayload } from '@/services/tenant.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';

function TenantBrandingForm() {
  const queryClient = useQueryClient();
  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant'],
    queryFn: tenantService.getMyTenant,
  });

  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#00c6ff');
  const [currency, setCurrency] = useState('XOF');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (tenant) {
      setName(tenant.name ?? '');
      setLogoUrl(tenant.logoUrl ?? '');
      setPrimaryColor(tenant.primaryColor ?? '#00c6ff');
      setCurrency(tenant.currency ?? 'XOF');
    }
  }, [tenant]);

  const mutation = useMutation({
    mutationFn: (payload: UpdateTenantBrandingPayload) => tenantService.updateBranding(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant'] });
      setSuccess('Paramètres sauvegardés');
      setError('');
      setTimeout(() => setSuccess(''), 3000);
    },
    onError: () => {
      setError('Erreur lors de la sauvegarde');
      setSuccess('');
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement...</p>;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-5 w-5" />
          Branding du tenant
        </CardTitle>
        <CardDescription>Logo, couleur et informations de votre organisation</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="tenant-name">Nom de l&apos;organisation</Label>
          <Input
            id="tenant-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom de votre entreprise"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="logo-url">URL du logo</Label>
          <Input
            id="logo-url"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="https://example.com/logo.png"
          />
          {logoUrl && (
            <img
              src={logoUrl}
              alt="Logo preview"
              className="mt-2 h-16 w-auto rounded border object-contain"
            />
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="primary-color">Couleur primaire</Label>
          <div className="flex items-center gap-3">
            <input
              id="primary-color"
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="h-10 w-16 cursor-pointer rounded border"
            />
            <Input
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              placeholder="#00c6ff"
              className="w-36"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="currency">Devise</Label>
          <Input
            id="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            placeholder="XOF"
          />
        </div>
        {success && <p className="text-sm text-green-600">{success}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button
          onClick={() => mutation.mutate({ name, logoUrl: logoUrl || undefined, primaryColor, currency })}
          disabled={mutation.isPending}
        >
          {mutation.isPending ? 'Enregistrement...' : 'Sauvegarder'}
        </Button>
      </CardContent>
    </Card>
  );
}

export default function TenantSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Paramètres du tenant</h1>
        <p className="text-muted-foreground">Personnalisez l&apos;apparence et les informations de votre organisation</p>
      </div>
      <Gate allowAny={['ADMIN', 'SUPER_ADMIN']} fallback={<p className="text-destructive">Accès refusé — rôle admin requis</p>}>
        <TenantBrandingForm />
      </Gate>
    </div>
  );
}
