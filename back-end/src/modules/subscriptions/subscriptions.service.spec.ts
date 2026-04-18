import { PrismaService } from '@database/prisma.service';
import { MailQueueProducer } from '@modules/queue/producers/mail-queue.producer';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { SubscriptionsService } from './subscriptions.service';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUB_ID = 'sub-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const baseSub = {
  id: SUB_ID,
  tenantId: TENANT_ID,
  plan: 'BASIC',
  status: 'ACTIVE',
  trialEndsAt: null,
  currentPeriodStart: new Date('2026-04-01'),
  currentPeriodEnd: new Date('2026-05-01'),
  monthlyPrice: 25000,
  currency: 'XOF',
  createdAt: new Date(),
  updatedAt: new Date(),
  invoices: [],
};

const baseUsageRecord = {
  id: 'usage-aaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  subscriptionId: SUB_ID,
  month: '2026-04',
  messageCount: 42,
  inputTokens: 10000,
  outputTokens: 5000,
  estimatedCost: 0.05,
};

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let prisma: DeepMockProxy<PrismaService>;
  let mailQueue: jest.Mocked<MailQueueProducer>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();
    mailQueue = {
      sendSubscriptionExpiryReminderEmail: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<MailQueueProducer>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: MailQueueProducer, useValue: mailQueue },
      ],
    }).compile();

    service = module.get(SubscriptionsService);
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('getMySubscription', () => {
    it('returns subscription with recent invoices', async () => {
      prisma.client.subscription.findUnique.mockResolvedValueOnce(baseSub as never);

      const result = await service.getMySubscription(TENANT_ID);

      expect(prisma.client.subscription.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: TENANT_ID },
          include: expect.objectContaining({ invoices: expect.any(Object) }),
        }),
      );
      expect(result).toEqual(baseSub);
    });

    it('throws NotFoundException when no subscription found', async () => {
      prisma.client.subscription.findUnique.mockResolvedValueOnce(null);

      await expect(service.getMySubscription(TENANT_ID)).rejects.toThrow(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('getUsage', () => {
    it('returns usage for current month with plan limits', async () => {
      prisma.client.subscription.findUnique.mockResolvedValueOnce(baseSub as never);
      prisma.client.usageRecord.findFirst.mockResolvedValueOnce(baseUsageRecord as never);

      const result = await service.getUsage(TENANT_ID);

      expect(result.plan).toBe('BASIC');
      expect(result.messageCount).toBe(42);
      expect(result.limit).toBe(1000); // BASIC plan limit
    });

    it('returns zero messageCount when no usage record found', async () => {
      prisma.client.subscription.findUnique.mockResolvedValueOnce(baseSub as never);
      prisma.client.usageRecord.findFirst.mockResolvedValueOnce(null);

      const result = await service.getUsage(TENANT_ID);

      expect(result.messageCount).toBe(0);
    });

    it('throws NotFoundException when subscription not found', async () => {
      prisma.client.subscription.findUnique.mockResolvedValueOnce(null);

      await expect(service.getUsage(TENANT_ID)).rejects.toThrow(NotFoundException);
    });

    it('returns correct limits for each plan', async () => {
      const planLimits: Record<string, number> = {
        TRIAL: 100,
        BASIC: 1000,
        PRO: 5000,
        ENTERPRISE: Number.MAX_SAFE_INTEGER,
      };

      for (const [plan, expectedLimit] of Object.entries(planLimits)) {
        prisma.client.subscription.findUnique.mockResolvedValueOnce({
          ...baseSub,
          plan,
        } as never);
        prisma.client.usageRecord.findFirst.mockResolvedValueOnce(null);

        const result = await service.getUsage(TENANT_ID);
        expect(result.limit).toBe(expectedLimit);
      }
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('updateSubscription', () => {
    it('updates plan and status', async () => {
      const updatedSub = { ...baseSub, plan: 'PRO', status: 'ACTIVE' };

      prisma.client.subscription.findUnique.mockResolvedValueOnce(baseSub as never);
      prisma.client.subscription.update.mockResolvedValueOnce(updatedSub as never);

      const result = await service.updateSubscription(TENANT_ID, { plan: 'PRO' });

      expect(prisma.client.subscription.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SUB_ID },
          data: expect.objectContaining({ plan: 'PRO' }),
        }),
      );
      expect(result.plan).toBe('PRO');
    });

    it('throws NotFoundException when subscription not found', async () => {
      prisma.client.subscription.findUnique.mockResolvedValueOnce(null);

      await expect(service.updateSubscription(TENANT_ID, { plan: 'PRO' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
