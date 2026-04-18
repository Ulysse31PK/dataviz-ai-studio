import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { INVOICE_PDF_QUEUE, InvoicePdfJob } from './invoice-pdf.processor';

@Injectable()
export class InvoicePdfProducer {
  private readonly logger = new Logger(InvoicePdfProducer.name);

  constructor(@InjectQueue(INVOICE_PDF_QUEUE) private readonly queue: Queue) {}

  async enqueue(data: InvoicePdfJob): Promise<void> {
    this.logger.log(`Enqueuing PDF generation for invoice ${data.invoiceId}`);
    await this.queue.add('generate', data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 3000 },
    });
  }
}
