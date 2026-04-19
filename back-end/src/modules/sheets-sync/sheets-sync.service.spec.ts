/**
 * SheetsSyncService — unit tests
 *
 * Verifies:
 * - getConfig returns the config for a tenant
 * - setupConfig upserts config and registers a cron job
 * - triggerSync throws when no config / disabled, enqueues job when enabled
 * - disableConfig updates isEnabled:false and removes cron job
 */
import { PrismaService } from '@database/prisma.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test, TestingModule } from '@nestjs/testing';
import { mockDeep, DeepMockProxy } from 'jest-mock-extended';
import { SHEETS_SYNC_QUEUE, SheetsSyncService } from './sheets-sync.service';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const baseConfig = {
  id: 'cfg-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  tenantId: TENANT_ID,
  spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
  syncDirection: 'BIDIRECTIONAL',
  syncSchedule: '0 */6 * * *',
  mappings: {},
  isEnabled: true,
  lastSyncedAt: null,
};

describe('SheetsSyncService', () => {
  let service: SheetsSyncService;
  let prisma: DeepMockProxy<PrismaService>;
  let mockQueue: { add: jest.Mock };
  let mockScheduler: {
    deleteCronJob: jest.Mock;
    addCronJob: jest.Mock;
  };

  beforeEach(async () => {
    mockQueue = { add: jest.fn().mockResolvedValue({ id: 'job-001' }) };
    mockScheduler = {
      deleteCronJob: jest.fn(),
      addCronJob: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SheetsSyncService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: getQueueToken(SHEETS_SYNC_QUEUE), useValue: mockQueue },
        { provide: SchedulerRegistry, useValue: mockScheduler },
      ],
    }).compile();

    service = module.get(SheetsSyncService);
    prisma = module.get(PrismaService);

    // Stub onModuleInit: return empty configs so no real cron jobs are registered
    (prisma.client.googleSheetsConfig.findMany as jest.Mock).mockResolvedValue([]);
    await service.onModuleInit();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ── getConfig ──────────────────────────────────────────────────────────────

  describe('getConfig', () => {
    it('calls prisma.googleSheetsConfig.findUnique with tenantId', async () => {
      (prisma.client.googleSheetsConfig.findUnique as jest.Mock).mockResolvedValue(baseConfig);

      const result = await service.getConfig(TENANT_ID);

      expect(prisma.client.googleSheetsConfig.findUnique).toHaveBeenCalledWith({
        where: { tenantId: TENANT_ID },
      });
      expect(result?.id).toBe(baseConfig.id);
    });

    it('returns null when no config exists', async () => {
      (prisma.client.googleSheetsConfig.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await service.getConfig(TENANT_ID);

      expect(result).toBeNull();
    });
  });

  // ── setupConfig ────────────────────────────────────────────────────────────

  describe('setupConfig', () => {
    const dto = {
      spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
      syncDirection: 'BIDIRECTIONAL' as const,
      syncSchedule: '0 */6 * * *',
      mappings: {},
    };

    it('upserts the config in DB', async () => {
      (prisma.client.googleSheetsConfig.upsert as jest.Mock).mockResolvedValue(baseConfig);

      const result = await service.setupConfig(TENANT_ID, dto);

      expect(prisma.client.googleSheetsConfig.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: TENANT_ID },
          create: expect.objectContaining({
            tenantId: TENANT_ID,
            spreadsheetId: dto.spreadsheetId,
            isEnabled: true,
          }),
          update: expect.objectContaining({
            spreadsheetId: dto.spreadsheetId,
            isEnabled: true,
          }),
        }),
      );
      expect(result.id).toBe(baseConfig.id);
    });

    it('registers a cron job after upsert', async () => {
      (prisma.client.googleSheetsConfig.upsert as jest.Mock).mockResolvedValue(baseConfig);

      await service.setupConfig(TENANT_ID, dto);

      expect(mockScheduler.addCronJob).toHaveBeenCalledWith(
        `sheets-sync:${TENANT_ID}`,
        expect.anything(),
      );
    });
  });

  // ── triggerSync ────────────────────────────────────────────────────────────

  describe('triggerSync', () => {
    it('throws NotFoundException when no config exists', async () => {
      (prisma.client.googleSheetsConfig.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.triggerSync(TENANT_ID)).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when config is disabled', async () => {
      (prisma.client.googleSheetsConfig.findUnique as jest.Mock).mockResolvedValue({
        ...baseConfig,
        isEnabled: false,
      });

      await expect(service.triggerSync(TENANT_ID)).rejects.toThrow(BadRequestException);
    });

    it('enqueues a sync job when config is enabled', async () => {
      (prisma.client.googleSheetsConfig.findUnique as jest.Mock).mockResolvedValue(baseConfig);

      const result = await service.triggerSync(TENANT_ID);

      expect(mockQueue.add).toHaveBeenCalledWith(
        'sync',
        expect.objectContaining({
          tenantId: TENANT_ID,
          configId: baseConfig.id,
          direction: 'BIDIRECTIONAL',
        }),
        expect.objectContaining({ attempts: 3 }),
      );
      expect(result.jobId).toBe('job-001');
      expect(result.status).toBe('queued');
      expect(result.direction).toBe('BIDIRECTIONAL');
    });
  });

  // ── disableConfig ──────────────────────────────────────────────────────────

  describe('disableConfig', () => {
    it('updates isEnabled:false in DB', async () => {
      const disabledConfig = { ...baseConfig, isEnabled: false };
      (prisma.client.googleSheetsConfig.update as jest.Mock).mockResolvedValue(disabledConfig);

      const result = await service.disableConfig(TENANT_ID);

      expect(prisma.client.googleSheetsConfig.update).toHaveBeenCalledWith({
        where: { tenantId: TENANT_ID },
        data: { isEnabled: false },
      });
      expect(result.isEnabled).toBe(false);
    });

    it('removes the cron job after disabling', async () => {
      const disabledConfig = { ...baseConfig, isEnabled: false };
      (prisma.client.googleSheetsConfig.update as jest.Mock).mockResolvedValue(disabledConfig);

      await service.disableConfig(TENANT_ID);

      expect(mockScheduler.deleteCronJob).toHaveBeenCalledWith(`sheets-sync:${TENANT_ID}`);
    });
  });
});
