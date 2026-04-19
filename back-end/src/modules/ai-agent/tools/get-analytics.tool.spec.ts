import { getAnalyticsTool } from './get-analytics.tool';
import { ToolContext } from './tool.types';

const baseTenantId = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockAnalytics = {
  getRevenue: jest.fn().mockResolvedValue({ total: 150000, period: 'month', count: 12 }),
  getTopProducts: jest.fn().mockResolvedValue([{ name: 'Thiof', revenue: 70000 }]),
  getTopCustomers: jest.fn().mockResolvedValue([{ name: 'Restaurant Dakar', revenue: 50000 }]),
  getStockAlerts: jest.fn().mockResolvedValue([{ name: 'Thiof', stock: 2, threshold: 10 }]),
};

const mockContext = {
  tenantId: baseTenantId,
  userId: 'user-1',
  conversationId: 'conv-1',
  services: {
    analytics: mockAnalytics,
  },
} as unknown as ToolContext;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getAnalyticsTool', () => {
  it('calls analytics.getRevenue with tenantId and period for "revenue" metric', async () => {
    mockAnalytics.getRevenue.mockResolvedValue({ total: 150000, period: 'month', count: 12 });

    const result = await getAnalyticsTool.handler(
      { metric: 'revenue', period: 'month' },
      mockContext,
    );

    expect(mockAnalytics.getRevenue).toHaveBeenCalledWith(baseTenantId, 'month');
    expect((result as { total: number }).total).toBe(150000);
  });

  it('uses "month" as default period when not specified', async () => {
    mockAnalytics.getRevenue.mockResolvedValue({ total: 200000, period: 'month', count: 15 });

    await getAnalyticsTool.handler({ metric: 'revenue' }, mockContext);

    expect(mockAnalytics.getRevenue).toHaveBeenCalledWith(baseTenantId, 'month');
  });

  it('calls analytics.getTopProducts for "top_products" metric', async () => {
    mockAnalytics.getTopProducts.mockResolvedValue([{ name: 'Thiof', revenue: 70000 }]);

    const result = await getAnalyticsTool.handler(
      { metric: 'top_products', limit: 5 },
      mockContext,
    );

    expect(mockAnalytics.getTopProducts).toHaveBeenCalledWith(baseTenantId, 5);
    expect(Array.isArray(result)).toBe(true);
  });

  it('uses default limit 10 for top_products when not specified', async () => {
    mockAnalytics.getTopProducts.mockResolvedValue([]);

    await getAnalyticsTool.handler({ metric: 'top_products' }, mockContext);

    expect(mockAnalytics.getTopProducts).toHaveBeenCalledWith(baseTenantId, 10);
  });

  it('calls analytics.getTopCustomers for "top_customers" metric', async () => {
    mockAnalytics.getTopCustomers.mockResolvedValue([
      { name: 'Restaurant Dakar', revenue: 50000 },
    ]);

    const result = await getAnalyticsTool.handler(
      { metric: 'top_customers', limit: 3 },
      mockContext,
    );

    expect(mockAnalytics.getTopCustomers).toHaveBeenCalledWith(baseTenantId, 3);
    expect(Array.isArray(result)).toBe(true);
  });

  it('calls analytics.getStockAlerts for "stock_alerts" metric', async () => {
    mockAnalytics.getStockAlerts.mockResolvedValue([
      { name: 'Thiof', stock: 2, threshold: 10 },
    ]);

    const result = await getAnalyticsTool.handler({ metric: 'stock_alerts' }, mockContext);

    expect(mockAnalytics.getStockAlerts).toHaveBeenCalledWith(baseTenantId);
    expect(Array.isArray(result)).toBe(true);
  });

  it('rejects invalid metric value', () => {
    expect(() =>
      getAnalyticsTool.inputSchema.parse({ metric: 'invalid_metric' }),
    ).toThrow();
  });

  it('rejects limit above 20', () => {
    expect(() =>
      getAnalyticsTool.inputSchema.parse({ metric: 'top_products', limit: 25 }),
    ).toThrow();
  });

  it('rejects limit below 1', () => {
    expect(() =>
      getAnalyticsTool.inputSchema.parse({ metric: 'top_products', limit: 0 }),
    ).toThrow();
  });
});
