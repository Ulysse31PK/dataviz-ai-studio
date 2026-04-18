'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { tenantService } from '@/services/tenant.service';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, BarChart3, Zap } from 'lucide-react';

const PLAN_LABELS: Record<string, string> = {
  TRIAL: 'Essai gratuit',
  BASIC: 'Basic',
  PRO: 'Pro',
  ENTERPRISE: 'Enterprise',
};

const PLAN_LIMITS: Record<string, { messages: number | string; users: number | string; storage: string }> = {
  TRIAL: { messages: 100, users: 1, storage: '100 MB' },
  BASIC: { messages: 1000, users: 2, storage: '1 GB' },
  PRO: { messages: 5000, users: 5, storage: '10 GB' },
  ENTERPRISE: { messages: 'Illimité', users: 'Illimité', storage: '100 GB' },
};

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  TRIAL: 'secondary',
  ACTIVE: 'default',
  PAST_DUE: 'destructive',
  SUSPENDED: 'destructive',
  CANCELLED: 'destructive',
};

const STATUS_LABEL: Record<string, string> = {
  TRIAL: 'Essai',
  ACTIVE: 'Actif',
  PAST_DUE: 'Paiement en retard',
  SUSPENDED: 'Suspendu',
  CANCELLED: 'Annulé',
};

export default function SubscriptionPage() {
  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant'],
    queryFn: tenantService.getMyTenant,
  });

  const sub = tenant?.subscription;
  const plan = sub?.plan ?? 'TRIAL';
  const limits = PLAN_LIMITS[plan] ?? PLAN_LIMITS.TRIAL;

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Chargement...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Abonnement</h1>
        <p className="text-muted-foreground">Votre plan actuel et votre consommation</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Plan actuel
          </CardTitle>
          <CardDescription>Informations sur votre abonnement</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold">{PLAN_LABELS[plan] ?? plan}</span>
            {sub?.status && (
              <Badge variant={STATUS_VARIANT[sub.status] ?? 'secondary'}>
                {STATUS_LABEL[sub.status] ?? sub.status}
              </Badge>
            )}
          </div>

          {sub?.trialEndsAt && (
            <p className="text-sm text-muted-foreground">
              Essai gratuit jusqu&apos;au{' '}
              {new Date(sub.trialEndsAt).toLocaleDateString('fr-FR')}
            </p>
          )}

          {sub?.currentPeriodEnd && (
            <p className="text-sm text-muted-foreground">
              Renouvellement le{' '}
              {new Date(sub.currentPeriodEnd).toLocaleDateString('fr-FR')}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Limites du plan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg border p-4 text-center">
              <p className="text-2xl font-bold">{limits.messages}</p>
              <p className="text-sm text-muted-foreground">Messages IA / mois</p>
            </div>
            <div className="rounded-lg border p-4 text-center">
              <p className="text-2xl font-bold">{limits.users}</p>
              <p className="text-sm text-muted-foreground">Utilisateurs</p>
            </div>
            <div className="rounded-lg border p-4 text-center">
              <p className="text-2xl font-bold">{limits.storage}</p>
              <p className="text-sm text-muted-foreground">Stockage</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {plan !== 'ENTERPRISE' && (
        <Card className="border-primary/50 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-primary" />
              Passer à la version supérieure
            </CardTitle>
            <CardDescription>
              Débloquez plus de messages IA, d&apos;utilisateurs et de stockage
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button>Voir les offres</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
