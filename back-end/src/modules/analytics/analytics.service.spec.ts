import { PrismaService } from '@database/prisma.service';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { AnalyticsService } from './analytics.service';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: DeepMockProxy<PrismaService>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(AnalyticsService);
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('getRevenue', () => {
    const rawRows = [
      { period: '2026-04-01T00:00:00.000Z', total: '175000', count: BigInt(5) },
    ];

    it('returns mapped revenue rows', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce(rawRows as never);

      const result = await service.getRevenue(TENANT_ID, 'month');

      expect(prisma.client.$queryRaw).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
      expect(result[0].total).toBe(175000);
      expect(result[0].count).toBe(5);
    });

    it('accepts custom from/to range', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce(rawRows as never);

      const from = new Date('2026-01-01');
      const to = new Date('2026-03-31');
      const result = await service.getRevenue(TENANT_ID, 'month', from, to);

      expect(result).toHaveLength(1);
    });

    it('returns empty array when no sales', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce([]);

      const result = await service.getRevenue(TENANT_ID, 'week');

      expect(result).toEqual([]);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('getTopProducts', () => {
    const rawProducts = [
      { productId: 'p1', name: 'Thiof', totalQty: '200', totalRevenue: '700000' },
      { productId: 'p2', name: 'Carpe', totalQty: '150', totalRevenue: '450000' },
    ];

    it('returns top products sorted by revenue', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce(rawProducts as never);

      const result = await service.getTopProducts(TENANT_ID);

      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('Thiof');
      expect(result[0].totalRevenue).toBe(700000);
      expect(result[0].totalQty).toBe(200);
    });

    it('passes custom limit to query', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce([] as never);

      await service.getTopProducts(TENANT_ID, 5);

      expect(prisma.client.$queryRaw).toHaveBeenCalledTimes(1);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('getTopCustomers', () => {
    const rawCustomers = [
      { customerId: 'c1', name: 'Restaurant Dakar', totalSpent: '280000', txCount: BigInt(8) },
    ];

    it('returns top customers with mapped types', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce(rawCustomers as never);

      const result = await service.getTopCustomers(TENANT_ID);

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Restaurant Dakar');
      expect(result[0].totalSpent).toBe(280000);
      expect(result[0].txCount).toBe(8);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('getStockAlerts', () => {
    const lowStockProducts = [
      { id: 'p1', name: 'Maquereau', unit: 'kg', stock: '2.5', lowStockThreshold: '10' },
    ];

    it('returns products with stock below threshold', async () => {
      prisma.client.$queryRaw.mockResolvedValueOnce(lowStockProducts as never);

      const result = await service.getStockAlerts(TENANT_ID);

      expect(prisma.client.$queryRaw).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
    });
  });
});
