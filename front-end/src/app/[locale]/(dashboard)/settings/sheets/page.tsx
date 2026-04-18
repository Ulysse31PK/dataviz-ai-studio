'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sheetsService } from '@/services/sheets.service';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, RefreshCw, Sheet, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

const DIRECTION_LABELS: Record<string, string> = {
  PULL: '⬇️ Import (Sheets → DataViz)',
  PUSH: '⬆️ Export (DataViz → Sheets)',
  BIDIRECTIONAL: '↕️ Bidirectionnel',
};

export default function SheetsSettingsPage() {
  const queryClient = useQueryClient();
  const [spreadsheetId, setSpreadsheetId] = useState('');
  const [direction, setDirection] = useState<'PULL' | 'PUSH' | 'BIDIRECTIONAL'>('PULL');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const { data: config, isLoading } = useQuery({
    queryKey: ['sheets-config'],
    queryFn: sheetsService.getConfig,
  });

  useEffect(() => {
    if (config) {
      setSpreadsheetId(config.spreadsheetId);
      setDirection(config.syncDirection);
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: () => sheetsService.setupConfig({ spreadsheetId, syncDirection: direction }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sheets-config'] });
      setSuccess('Configuration sauvegardée');
      setError('');
      setTimeout(() => setSuccess(''), 3000);
    },
    onError: () => {
      setError('Erreur lors de la sauvegarde');
      setSuccess('');
    },
  });

  const syncMutation = useMutation({
    mutationFn: sheetsService.syncNow,
    onSuccess: () => {
      setSuccess('Synchronisation démarrée');
      setTimeout(() => setSuccess(''), 3000);
    },
    onError: () => {
      setError('Erreur lors de la synchronisation');
    },
  });

  const disableMutation = useMutation({
    mutationFn: sheetsService.disable,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sheets-config'] });
      setSuccess('Synchronisation désactivée');
      setTimeout(() => setSuccess(''), 3000);
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement...</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Google Sheets</h1>
        <p className="text-muted-foreground">
          Synchronisez vos données avec un Google Sheet
        </p>
      </div>

      {config?.isEnabled && (
        <div className="flex items-center gap-3 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3">
          <Sheet className="h-4 w-4 text-green-600" />
          <div className="flex-1 text-sm">
            <span className="font-medium text-green-700">Synchronisation active</span>
            {config.lastSyncedAt && (
              <span className="ml-2 text-muted-foreground">
                — Dernière sync : {new Date(config.lastSyncedAt).toLocaleString('fr-FR')}
              </span>
            )}
          </div>
          <Badge variant="default">
            {DIRECTION_LABELS[config.syncDirection] ?? config.syncDirection}
          </Badge>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sheet className="h-5 w-5" />
            Configuration
          </CardTitle>
          <CardDescription>
            Collez l&apos;ID de votre Google Sheet (visible dans l&apos;URL :{' '}
            <code className="text-xs">
              docs.google.com/spreadsheets/d/<strong>SPREADSHEET_ID</strong>/edit
            </code>
            )
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="spreadsheet-id">ID du Google Sheet</Label>
            <Input
              id="spreadsheet-id"
              value={spreadsheetId}
              onChange={(e) => setSpreadsheetId(e.target.value)}
              placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
            />
          </div>

          <div className="space-y-2">
            <Label>Direction de synchronisation</Label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['PULL', 'PUSH', 'BIDIRECTIONAL'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDirection(d)}
                  className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                    direction === d
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'hover:bg-muted'
                  }`}
                >
                  {DIRECTION_LABELS[d]}
                </button>
              ))}
            </div>
          </div>

          {success && <p className="text-sm text-green-600">{success}</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!spreadsheetId.trim() || saveMutation.isPending}
            >
              {saveMutation.isPending ? 'Sauvegarde...' : 'Sauvegarder'}
            </Button>
            {config && (
              <Button
                variant="outline"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
              >
                {syncMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Sync maintenant
              </Button>
            )}
            {config?.isEnabled && (
              <Button
                variant="destructive"
                onClick={() => disableMutation.mutate()}
                disabled={disableMutation.isPending}
              >
                Désactiver
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Format attendu du Sheet</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>Pour le PULL (import produits), les colonnes attendues sont :</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b">
                  {['name', 'prix', 'stock', 'sku'].map((h) => (
                    <th key={h} className="border px-3 py-1 text-left font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {['Thiof entier', '3500', '50', 'THIOF-001'].map((v) => (
                    <td key={v} className="border px-3 py-1">{v}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="flex items-center gap-1">
            <ExternalLink className="h-3 w-3" />
            Le compte de service doit avoir accès en lecture au Sheet.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
