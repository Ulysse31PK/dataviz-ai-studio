import { PrismaService } from '@database/prisma.service';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Queue } from 'bullmq';
import { CronJob } from 'cron';
import { Decimal, type InputJsonValue } from '@prisma/client/runtime/client';
import { SetupSheetsConfigDto } from './dto/sheets.dto';

export const SHEETS_SYNC_QUEUE = 'sheets-sync';

@Injectable()
export class SheetsSyncService implements OnModuleInit {
  private readonly logger = new Logger(SheetsSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(SHEETS_SYNC_QUEUE) private readonly sheetsQueue: Queue,
    private readonly schedulerRegistry: SchedulerRegistry,
  ) {}

  async onModuleInit() {
    // Register a cron job for every enabled GoogleSheetsConfig
    const configs = await this.prisma.client.googleSheetsConfig.findMany({
      where: { isEnabled: true },
    });

    for (const config of configs) {
      this.registerCronJob(config.tenantId, config.syncSchedule, config.id);
    }

    this.logger.log(`Registered ${configs.length} Sheets sync cron job(s)`);
  }

  private registerCronJob(tenantId: string, cronExpression: string, configId: string): void {
    const jobName = `sheets-sync:${tenantId}`;

    // Remove existing job if any
    try {
      this.schedulerRegistry.deleteCronJob(jobName);
    } catch {
      // Job didn't exist — that's fine
    }

    const job = new CronJob(cronExpression, async () => {
      this.logger.log(`Auto-sync triggered for tenant ${tenantId} (cron: ${cronExpression})`);
      try {
        await this.sheetsQueue.add(
          'sync',
          { tenantId, configId, direction: 'BIDIRECTIONAL' },
          { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
        );
      } catch (err) {
        this.logger.error(`Failed to enqueue auto-sync for tenant ${tenantId}: ${String(err)}`);
      }
    });

    this.schedulerRegistry.addCronJob(jobName, job as never);
    job.start();
    this.logger.log(`Cron job registered: ${jobName} (${cronExpression})`);
  }

  private removeCronJob(tenantId: string): void {
    const jobName = `sheets-sync:${tenantId}`;
    try {
      this.schedulerRegistry.deleteCronJob(jobName);
      this.logger.log(`Cron job removed: ${jobName}`);
    } catch {
      // Job didn't exist
    }
  }

  async getConfig(tenantId: string) {
    return this.prisma.client.googleSheetsConfig.findUnique({
      where: { tenantId },
    });
  }

  async setupConfig(tenantId: string, dto: SetupSheetsConfigDto) {
    const config = await this.prisma.client.googleSheetsConfig.upsert({
      where: { tenantId },
      create: {
        tenantId,
        spreadsheetId: dto.spreadsheetId,
        syncDirection: dto.syncDirection,
        syncSchedule: dto.syncSchedule,
        mappings: dto.mappings as unknown as InputJsonValue,
        isEnabled: true,
      },
      update: {
        spreadsheetId: dto.spreadsheetId,
        syncDirection: dto.syncDirection,
        syncSchedule: dto.syncSchedule,
        mappings: dto.mappings as unknown as InputJsonValue,
        isEnabled: true,
      },
    });

    // Register (or re-register) the cron job with updated schedule
    this.registerCronJob(tenantId, config.syncSchedule, config.id);
    return config;
  }

  async triggerSync(tenantId: string) {
    const config = await this.prisma.client.googleSheetsConfig.findUnique({
      where: { tenantId },
    });
    if (!config) throw new NotFoundException('Google Sheets config not found. Please setup first.');
    if (!config.isEnabled) throw new BadRequestException('Google Sheets sync is disabled.');

    const job = await this.sheetsQueue.add(
      'sync',
      { tenantId, configId: config.id, direction: config.syncDirection },
      { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
    );

    this.logger.log(`Sheets sync job ${job.id} queued for tenant ${tenantId}`);
    return { jobId: job.id, status: 'queued', direction: config.syncDirection };
  }

  async disableConfig(tenantId: string) {
    const config = await this.prisma.client.googleSheetsConfig.update({
      where: { tenantId },
      data: { isEnabled: false },
    });
    // Remove the cron job so no further auto-syncs run
    this.removeCronJob(tenantId);
    return config;
  }

  /**
   * PULL: Read rows from Google Sheets and upsert products in DB.
   * Called by the BullMQ processor.
   */
  async pullFromSheets(tenantId: string, config: {
    spreadsheetId: string;
    mappings: Record<string, string>;
  }): Promise<{ imported: number }> {
    // Dynamic import — googleapis is optional
    let google: typeof import('googleapis')['google'];
    try {
      ({ google } = await import('googleapis'));
    } catch {
      throw new BadRequestException(
        'googleapis package not installed. Run: pnpm add googleapis',
      );
    }

    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      },
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });

    const sheets = google.sheets({ version: 'v4', auth });
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: config.spreadsheetId,
      range: 'A1:Z1000',
    });

    const rows = response.data.values ?? [];
    if (rows.length < 2) return { imported: 0 };

    const headers = rows[0].map((h: string) => h.toLowerCase().trim());
    const dataRows = rows.slice(1);

    // Map header index by field name (using mappings or defaults)
    const nameIdx = headers.indexOf(config.mappings['name'] ?? 'name');
    const priceIdx = headers.indexOf(config.mappings['unitPrice'] ?? 'prix');
    const stockIdx = headers.indexOf(config.mappings['stock'] ?? 'stock');
    const skuIdx = headers.indexOf(config.mappings['sku'] ?? 'sku');

    let imported = 0;
    for (const row of dataRows) {
      const name = row[nameIdx]?.toString().trim();
      if (!name) continue;

      const unitPrice = priceIdx >= 0 ? Number(row[priceIdx]) : 0;
      const stock = stockIdx >= 0 ? new Decimal(row[stockIdx] ?? 0) : null;
      const sku = skuIdx >= 0 ? row[skuIdx]?.toString().trim() : null;

      await this.prisma.client.product.upsert({
        where: { tenantId_name: { tenantId, name } } as never,
        create: {
          tenantId,
          name,
          unitPrice: new Decimal(unitPrice),
          stock,
          sku: sku || null,
          unit: 'unité',
          isActive: true,
        },
        update: {
          unitPrice: new Decimal(unitPrice),
          stock,
          ...(sku && { sku }),
        },
      });
      imported++;
    }

    await this.prisma.client.googleSheetsConfig.update({
      where: { tenantId },
      data: { lastSyncedAt: new Date() },
    });

    this.logger.log(`PULL sync: ${imported} products upserted for tenant ${tenantId}`);
    return { imported };
  }

  /**
   * PUSH: Write recent transactions to Google Sheets.
   */
  async pushToSheets(tenantId: string, config: {
    spreadsheetId: string;
    mappings: Record<string, string>;
  }): Promise<{ exported: number }> {
    let google: typeof import('googleapis')['google'];
    try {
      ({ google } = await import('googleapis'));
    } catch {
      throw new BadRequestException(
        'googleapis package not installed. Run: pnpm add googleapis',
      );
    }

    const auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      },
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    const transactions = await this.prisma.client.transaction.findMany({
      where: { tenantId, status: 'CONFIRMED' },
      include: { customer: true },
      orderBy: { occurredAt: 'desc' },
      take: 500,
    });

    const headers = ['Référence', 'Date', 'Type', 'Client', 'Montant', 'Source'];
    const rows = transactions.map((t) => [
      t.reference,
      new Date(t.occurredAt).toLocaleDateString('fr-FR'),
      t.type,
      t.customer?.name ?? '',
      t.totalAmount.toString(),
      t.createdByAgent ? 'IA' : 'Manuel',
    ]);

    const sheets = google.sheets({ version: 'v4', auth });
    await sheets.spreadsheets.values.update({
      spreadsheetId: config.spreadsheetId,
      range: 'Transactions!A1',
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [headers, ...rows] },
    });

    await this.prisma.client.googleSheetsConfig.update({
      where: { tenantId },
      data: { lastSyncedAt: new Date() },
    });

    this.logger.log(`PUSH sync: ${rows.length} transactions exported for tenant ${tenantId}`);
    return { exported: rows.length };
  }
}
