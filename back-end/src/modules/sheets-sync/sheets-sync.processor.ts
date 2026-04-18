import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SheetsSyncService, SHEETS_SYNC_QUEUE } from './sheets-sync.service';
import { PrismaService } from '@database/prisma.service';

interface SyncJobData {
  tenantId: string;
  configId: string;
  direction: 'PULL' | 'PUSH' | 'BIDIRECTIONAL';
}

@Processor(SHEETS_SYNC_QUEUE, { concurrency: 2 })
export class SheetsSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(SheetsSyncProcessor.name);

  constructor(
    private readonly sheetsSyncService: SheetsSyncService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<SyncJobData>): Promise<void> {
    const { tenantId, direction } = job.data;
    this.logger.log(`Processing sheets sync job ${job.id} — tenant ${tenantId} — direction ${direction}`);

    const config = await this.prisma.client.googleSheetsConfig.findUnique({
      where: { tenantId },
    });

    if (!config) {
      this.logger.warn(`No GoogleSheetsConfig for tenant ${tenantId} — skipping`);
      return;
    }

    const mappings = (config.mappings as Record<string, string>) ?? {};

    try {
      if (direction === 'PULL' || direction === 'BIDIRECTIONAL') {
        const result = await this.sheetsSyncService.pullFromSheets(tenantId, {
          spreadsheetId: config.spreadsheetId,
          mappings,
        });
        this.logger.log(`PULL done: ${result.imported} products imported`);
      }

      if (direction === 'PUSH' || direction === 'BIDIRECTIONAL') {
        const result = await this.sheetsSyncService.pushToSheets(tenantId, {
          spreadsheetId: config.spreadsheetId,
          mappings,
        });
        this.logger.log(`PUSH done: ${result.exported} transactions exported`);
      }
    } catch (error) {
      this.logger.error(`Sheets sync failed for tenant ${tenantId}`, error);
      throw error; // Let BullMQ handle retries
    }
  }
}
