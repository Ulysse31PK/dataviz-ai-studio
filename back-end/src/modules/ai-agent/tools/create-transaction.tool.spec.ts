import { createTransactionTool } from './create-transaction.tool';
import { ToolContext } from './tool.types';

const baseTenantId = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockTransaction = {
  id: 'txn-1',
  reference: 'TX-2026-000001',
  type: 'SALE',
  status: 'CONFIRMED',
  totalAmount: '17500',
  occurredAt: new Date('2026-04-19T10:00:00.000Z'),
  items: [{ id: 'item-1' }],
};

const mockContext = {
  tenantId: baseTenantId,
  userId: 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  conversationId: 'conv-1',
  services: {
    transactions: {
      create: jest.fn().mockResolvedValue(mockTransaction),
    },
  },
} as unknown as ToolContext;

beforeEach(() => {
  jest.clearAllMocks();
  (mockContext.services.transactions.create as jest.Mock).mockResolvedValue(mockTransaction);
});

describe('createTransactionTool', () => {
  const baseInput = {
    type: 'SALE' as const,
    items: [{ productId: 'prod-1', quantity: 5, unitPrice: 3500 }],
  };

  it('calls transactions.create with correct payload', async () => {
    const result = await createTransactionTool.handler(baseInput, mockContext);

    expect(mockContext.services.transactions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'SALE',
        items: baseInput.items,
      }),
      expect.objectContaining({ sub: mockContext.userId, tenantId: baseTenantId }),
      { fromAgent: true, conversationId: 'conv-1' },
    );
    expect((result as { reference: string }).reference).toBe('TX-2026-000001');
  });

  it('passes fromAgent:true and conversationId to transactions.create', async () => {
    await createTransactionTool.handler(baseInput, mockContext);

    const thirdArg = (mockContext.services.transactions.create as jest.Mock).mock.calls[0][2];
    expect(thirdArg.fromAgent).toBe(true);
    expect(thirdArg.conversationId).toBe('conv-1');
  });

  it('returns mapped transaction fields', async () => {
    const result = (await createTransactionTool.handler(baseInput, mockContext)) as {
      id: string;
      reference: string;
      type: string;
      status: string;
      totalAmount: number;
      itemCount: number;
    };

    expect(result.id).toBe('txn-1');
    expect(result.type).toBe('SALE');
    expect(result.status).toBe('CONFIRMED');
    expect(result.totalAmount).toBe(17500); // numeric, not string
    expect(result.itemCount).toBe(1);
  });

  it('uses SALE as default type when not specified', async () => {
    await createTransactionTool.handler(
      { items: [{ productId: 'prod-1', quantity: 1, unitPrice: 1000 }] } as never,
      mockContext,
    );

    const firstArg = (mockContext.services.transactions.create as jest.Mock).mock.calls[0][0];
    expect(firstArg.type).toBe('SALE');
  });

  it('forwards customerId and paymentMethod when provided', async () => {
    await createTransactionTool.handler(
      {
        ...baseInput,
        customerId: 'cust-1',
        paymentMethod: 'WAVE',
      },
      mockContext,
    );

    const firstArg = (mockContext.services.transactions.create as jest.Mock).mock.calls[0][0];
    expect(firstArg.customerId).toBe('cust-1');
    expect(firstArg.paymentMethod).toBe('WAVE');
  });

  it('rejects input with empty items array', () => {
    expect(() =>
      createTransactionTool.inputSchema.parse({ type: 'SALE', items: [] }),
    ).toThrow();
  });

  it('rejects input with negative quantity', () => {
    expect(() =>
      createTransactionTool.inputSchema.parse({
        items: [{ productId: 'p1', quantity: -1, unitPrice: 100 }],
      }),
    ).toThrow();
  });
});
