'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import { analyticsService } from '@/services/analytics.service';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, BarChart3, MessageSquare, TrendingUp } from 'lucide-react';
import { Link } from '@/i18n/navigation';

export default function DashboardPage() {
  const { user } = useAuth();

  const { data: revenue } = useQuery({
    queryKey: ['analytics', 'revenue', 'month'],
    queryFn: () => analyticsService.getRevenue('month'),
  });

  const { data: topProducts } = useQuery({
    queryKey: ['analytics', 'top-products'],
    queryFn: () => analyticsService.getTopProducts(5),
  });

  const { data: stockAlerts } = useQuery({
    queryKey: ['analytics', 'stock-alerts'],
    queryFn: () => analyticsService.getStockAlerts(),
  });

  const totalRevenue = revenue?.reduce((sum, r) => sum + r.total, 0) ?? 0;
  const totalTransactions = revenue?.reduce((sum, r) => sum + r.count, 0) ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Bonjour, {user?.name?.split(' ')[0] ?? '…'} 👋
          </h1>
          <p className="text-muted-foreground">Voici un aperçu de votre activité ce mois-ci.</p>
        </div>
        <Button asChild>
          <Link href="/chat">
            <MessageSquare className="mr-2 h-4 w-4" />
            Discuter avec l&apos;IA
          </Link>
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Chiffre d&apos;affaires (mois)
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {totalRevenue.toLocaleString('fr-FR')} XOF
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totalTransactions} transaction{totalTransactions > 1 ? 's' : ''}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Top produit
            </CardTitle>
            <BarChart3 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold truncate">
              {topProducts?.[0]?.name ?? '—'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {topProducts?.[0]
                ? `${Number(topProducts[0].totalRevenue).toLocaleString('fr-FR')} XOF`
                : 'Aucune donnée'}
            </p>
          </CardContent>
        </Card>

        <Card className={stockAlerts && stockAlerts.length > 0 ? 'border-destructive/50' : ''}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Alertes stock
            </CardTitle>
            <AlertTriangle
              className={`h-4 w-4 ${stockAlerts && stockAlerts.length > 0 ? 'text-destructive' : 'text-muted-foreground'}`}
            />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {stockAlerts?.length ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              produit{(stockAlerts?.length ?? 0) > 1 ? 's' : ''} en stock bas
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Top products + Stock alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top 5 products */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Top 5 produits</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/products">
                Voir tout <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!topProducts || topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune donnée disponible.</p>
            ) : (
              <ul className="space-y-2">
                {topProducts.map((p, i) => (
                  <li key={p.productId} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className="w-5 text-right text-muted-foreground">{i + 1}.</span>
                      <span className="truncate max-w-[160px]">{p.name}</span>
                    </span>
                    <span className="font-medium tabular-nums">
                      {Number(p.totalRevenue).toLocaleString('fr-FR')} XOF
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Stock alerts */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Alertes stock bas</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/products">
                Gérer <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!stockAlerts || stockAlerts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tous les stocks sont OK.</p>
            ) : (
              <ul className="space-y-2">
                {stockAlerts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-sm">
                    <span className="truncate max-w-[160px]">{a.name}</span>
                    <Badge variant="destructive" className="tabular-nums">
                      {Number(a.stock).toFixed(1)} / {Number(a.lowStockThreshold).toFixed(1)} {a.unit}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* CTA to chat */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-col items-center gap-3 py-8 sm:flex-row sm:justify-between">
          <div>
            <p className="font-semibold">Besoin d&apos;aide ou d&apos;analyse ?</p>
            <p className="text-sm text-muted-foreground">
              Posez vos questions à l&apos;assistant IA — enregistrement de ventes, CA, stocks…
            </p>
          </div>
          <Button asChild className="shrink-0">
            <Link href="/chat">
              <MessageSquare className="mr-2 h-4 w-4" />
              Démarrer une conversation
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
