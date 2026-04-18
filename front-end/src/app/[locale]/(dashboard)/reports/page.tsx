'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Report, reportsService } from '@/services/reports.service';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileText, Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';

const STATUS_LABEL: Record<string, string> = {
  PENDING: 'En attente',
  GENERATING: 'En cours',
  READY: 'Prêt',
  FAILED: 'Erreur',
};

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  PENDING: 'secondary',
  GENERATING: 'secondary',
  READY: 'default',
  FAILED: 'destructive',
};

function ReportRow({ report, onRefresh }: { report: Report; onRefresh: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-lg border px-4 py-3">
      <div className="flex items-center gap-3">
        <FileText className="h-5 w-5 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium">Rapport #{report.reportId.slice(0, 8)}</p>
          <Badge variant={STATUS_VARIANT[report.status] ?? 'secondary'} className="mt-1 text-xs">
            {STATUS_LABEL[report.status] ?? report.status}
          </Badge>
        </div>
      </div>
      <div className="flex gap-2">
        {report.status === 'GENERATING' || report.status === 'PENDING' ? (
          <Button variant="ghost" size="icon" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        ) : report.status === 'READY' && report.url ? (
          <Button variant="outline" size="sm" asChild>
            <a href={report.url} target="_blank" rel="noreferrer">
              <Download className="mr-2 h-4 w-4" />
              Télécharger
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);

  const generateMutation = useMutation({
    mutationFn: () => reportsService.generate(),
    onSuccess: (report) => {
      setReports((prev) => [report, ...prev]);
    },
  });

  const handleRefresh = async (reportId: string) => {
    const updated = await reportsService.getStatus(reportId);
    setReports((prev) => prev.map((r) => (r.reportId === reportId ? updated : r)));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Rapports</h1>
          <p className="text-muted-foreground">Générez et téléchargez vos rapports PDF</p>
        </div>
        <Button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
          {generateMutation.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <FileText className="mr-2 h-4 w-4" />
          )}
          Générer un rapport
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Rapports générés ({reports.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <FileText className="mb-3 h-10 w-10 text-muted-foreground" />
              <p className="font-medium">Aucun rapport</p>
              <p className="text-sm text-muted-foreground">
                Cliquez sur "Générer un rapport" pour créer votre premier rapport PDF
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => (
                <ReportRow
                  key={report.reportId}
                  report={report}
                  onRefresh={() => handleRefresh(report.reportId)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
