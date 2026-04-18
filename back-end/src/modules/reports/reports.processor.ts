import { PrismaService } from '@database/prisma.service';
import { GatewayService } from '@modules/gateway/gateway.service';
import { StorageService } from '@modules/storage/storage.service';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { REPORTS_QUEUE, ReportJob, ReportsService } from './reports.service';

@Processor(REPORTS_QUEUE, { concurrency: 2 })
export class ReportsProcessor extends WorkerHost {
  private readonly logger = new Logger(ReportsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly reportsService: ReportsService,
    private readonly gatewayService: GatewayService,
  ) {
    super();
  }

  async process(job: Job<ReportJob>): Promise<void> {
    const { reportId, tenantId } = job.data;
    this.logger.log(`Generating PDF report ${reportId} for tenant ${tenantId}`);

    try {
      const pdfBuffer = await this.generatePdf(job.data);

      const filename = `reports/${tenantId}/${reportId}.pdf`;

      await this.storage.upload(filename, pdfBuffer, 'application/pdf');

      const url = await this.storage.getSignedUrl(filename, 24 * 60 * 60);

      this.reportsService.updateReport(reportId, 'READY', url);
      this.logger.log(`Report ${reportId} ready: ${url}`);

      // Push WebSocket event to all sockets in the tenant room
      this.gatewayService.emitToRoom(`tenant:${tenantId}`, 'report.ready', {
        reportId,
        url,
      });
    } catch (err) {
      this.logger.error(`Report ${reportId} failed: ${String(err)}`);
      this.reportsService.updateReport(reportId, 'FAILED');
      throw err;
    }
  }

  private async generatePdf(job: ReportJob): Promise<Buffer> {
    // Dynamic import — pdfkit is optional dep added in Phase 2
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const PDFDocument = require('pdfkit') as typeof import('pdfkit');

    const { tenantId } = job;

    const tenant = await this.prisma.client.tenant.findUnique({ where: { id: tenantId } });

    const transactions = await this.prisma.client.transaction.findMany({
      where: { tenantId, status: 'CONFIRMED' },
      include: { customer: true, items: { include: { product: true } } },
      orderBy: { occurredAt: 'desc' },
      take: 100,
    });

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40 });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(20).text(tenant?.name ?? 'Rapport', { align: 'center' });
      doc.fontSize(12).text(`Généré le ${new Date().toLocaleDateString('fr-FR')}`, { align: 'center' });
      doc.moveDown();

      // Summary
      const totalRevenue = transactions
        .filter((t) => t.type === 'SALE')
        .reduce((sum, t) => sum + Number(t.totalAmount), 0);

      doc.fontSize(14).text(`Résumé`);
      doc.fontSize(11).text(`Transactions: ${transactions.length}`);
      doc.text(`CA Total (Ventes): ${totalRevenue.toLocaleString('fr-FR')} ${tenant?.currency ?? 'XOF'}`);
      doc.moveDown();

      // Transactions table
      doc.fontSize(14).text('Dernières transactions (100)');
      doc.moveDown(0.5);

      for (const tx of transactions) {
        doc
          .fontSize(10)
          .text(
            `${tx.reference} | ${tx.occurredAt.toLocaleDateString('fr-FR')} | ${tx.type} | ${Number(tx.totalAmount).toLocaleString()} ${tenant?.currency ?? 'XOF'}`,
          );
      }

      doc.end();
    });
  }
}
