import { PrismaModule } from '@database/prisma.module';
import { StorageModule } from '@modules/storage/storage.module';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { InvoicePdfProcessor, INVOICE_PDF_QUEUE } from './invoice-pdf.processor';
import { InvoicePdfProducer } from './invoice-pdf.producer';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    BullModule.registerQueue({ name: INVOICE_PDF_QUEUE }),
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, InvoicePdfProducer, InvoicePdfProcessor],
  exports: [PaymentsService, InvoicePdfProducer],
})
export class PaymentsModule {}
