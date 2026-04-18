import { PrismaService } from '@database/prisma.service';
import { StorageService } from '@modules/storage/storage.service';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

export const INVOICE_PDF_QUEUE = 'invoice-pdf';

export interface InvoicePdfJob {
  invoiceId: string;
  tenantId: string;
}

@Processor(INVOICE_PDF_QUEUE, { concurrency: 3 })
export class InvoicePdfProcessor extends WorkerHost {
  private readonly logger = new Logger(InvoicePdfProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job<InvoicePdfJob>): Promise<void> {
    const { invoiceId, tenantId } = job.data;
    this.logger.log(`Generating PDF for invoice ${invoiceId}`);

    try {
      const invoice = await this.prisma.client.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          subscription: {
            include: { tenant: true },
          },
        },
      });

      if (!invoice) {
        this.logger.warn(`Invoice ${invoiceId} not found — skipping PDF`);
        return;
      }

      const pdfBuffer = await this.generateInvoicePdf(invoice);

      const filename = `invoices/${tenantId}/${invoiceId}.pdf`;
      await this.storage.upload(filename, pdfBuffer, 'application/pdf');
      const pdfUrl = await this.storage.getSignedUrl(filename, 365 * 24 * 60 * 60); // 1 year

      await this.prisma.client.invoice.update({
        where: { id: invoiceId },
        data: { pdfUrl },
      });

      this.logger.log(`Invoice ${invoiceId} PDF ready: ${pdfUrl}`);
    } catch (err) {
      this.logger.error(`Invoice ${invoiceId} PDF generation failed: ${String(err)}`);
      throw err;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async generateInvoicePdf(invoice: any): Promise<Buffer> {
    // Dynamic import — pdfkit is optional dep
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const PDFDocument = require('pdfkit') as typeof import('pdfkit');

    const tenant = invoice.subscription?.tenant;
    const tenantName: string = tenant?.name ?? 'DataViz AI Studio';
    const currency: string = tenant?.currency ?? 'XOF';

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // ── Header ──────────────────────────────────────────────
      doc.fontSize(22).font('Helvetica-Bold').text('FACTURE', { align: 'right' });
      doc.fontSize(11).font('Helvetica').text(`N° ${invoice.number}`, { align: 'right' });
      doc.text(
        `Date : ${new Date(invoice.createdAt).toLocaleDateString('fr-FR')}`,
        { align: 'right' },
      );
      doc.moveDown(2);

      // ── Émetteur / destinataire ─────────────────────────────
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .text('DataViz AI Studio');
      doc
        .fontSize(10)
        .font('Helvetica')
        .text('ZI Tech · Abidjan, Côte d\'Ivoire')
        .text('contact@dataviz.studio');
      doc.moveDown();

      doc.fontSize(12).font('Helvetica-Bold').text('Facturé à :');
      doc.fontSize(10).font('Helvetica').text(tenantName);
      doc.moveDown(2);

      // ── Période de facturation ──────────────────────────────
      const periodStart = new Date(invoice.periodStart).toLocaleDateString('fr-FR');
      const periodEnd = new Date(invoice.periodEnd).toLocaleDateString('fr-FR');
      doc
        .fontSize(10)
        .font('Helvetica')
        .text(`Période : ${periodStart} → ${periodEnd}`);
      doc.moveDown();

      // ── Tableau ─────────────────────────────────────────────
      const tableTop = doc.y;
      const col1 = 50;
      const col2 = 300;
      const col3 = 430;

      doc.fontSize(10).font('Helvetica-Bold');
      doc.text('Description', col1, tableTop);
      doc.text('Quantité', col2, tableTop);
      doc.text('Montant', col3, tableTop);
      doc.moveDown(0.5);

      doc
        .moveTo(col1, doc.y)
        .lineTo(550, doc.y)
        .strokeColor('#cccccc')
        .stroke();
      doc.moveDown(0.5);

      const plan: string = invoice.subscription?.plan ?? 'BASIC';
      const amount = Number(invoice.amount);

      doc.fontSize(10).font('Helvetica');
      doc.text(`Abonnement ${plan}`, col1, doc.y);
      doc.text('1 mois', col2, doc.y - doc.currentLineHeight());
      doc.text(
        `${amount.toLocaleString('fr-FR')} ${currency}`,
        col3,
        doc.y - doc.currentLineHeight(),
      );
      doc.moveDown(0.5);

      doc
        .moveTo(col1, doc.y)
        .lineTo(550, doc.y)
        .strokeColor('#cccccc')
        .stroke();
      doc.moveDown();

      // ── Total ───────────────────────────────────────────────
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .text(
          `Total : ${amount.toLocaleString('fr-FR')} ${currency}`,
          { align: 'right' },
        );
      doc.moveDown();

      // ── Statut paiement ─────────────────────────────────────
      const statusLabel = invoice.status === 'PAID' ? '✓ PAYÉ' : 'EN ATTENTE DE PAIEMENT';
      doc.fontSize(11).font('Helvetica').text(`Statut : ${statusLabel}`, { align: 'right' });
      if (invoice.paidAt) {
        doc.text(
          `Payé le : ${new Date(invoice.paidAt).toLocaleDateString('fr-FR')}`,
          { align: 'right' },
        );
      }

      // ── Footer ──────────────────────────────────────────────
      doc
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#888888')
        .text('DataViz AI Studio · ZI Tech · Merci pour votre confiance.', 50, 700, {
          align: 'center',
          width: 500,
        });

      doc.end();
    });
  }
}
