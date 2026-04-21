import { queryTransactionsTool } from './query-transactions.tool';
import { ToolContext } from './tool.types';

const baseTenantId = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockTransaction = {
  id: 'txn-1',
  reference: 'TX-2026-000001',
  type: 'SALE',
  status: 'CONFIRMED',
  totalAmount: '17500',
  occurredAt: new Date('2026-04-19T10:00:00.000Z'),
  customer: { name: 'Restaurant Dakar' },
  items: [{ id: 'item-1' }],
};

const mockContext = {
  tenantId: baseTenantId,
  userId: 'user-1',
  conversationId: 'conv-1',
  services: {
    transactions: {
      findAll: jest.fn(),
    },
  },
} as unknown as ToolContext;

beforeEach(() => {
  jest.clearAllMocks();
  (mockContext.services.transactions.findAll as jest.Mock).mockResolvedValue({
    transactions: [mockTransaction],
    total: 1,
  });
});

describe('queryTransactionsTool', () => {
  it('calls transactions.findAll with tenantId', async () => {
    await queryTransactionsTool.handler({ limit: 10 }, mockContext);

    expect(mockContext.services.transactions.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 10 }),
      baseTenantId,
    );
  });

  it('returns mapped transactions with correct fields', async () => {
    const result = (await queryTransactionsTool.handler({ limit: 10 }, mockContext)) as {
      total: number;
      transactions: Array<{
        id: string;
        reference: string;
        type: string;
        status: string;
        totalAmount: number;
        customer: string | null;
        itemCount: number;
      }>;
    };

    expect(result.total).toBe(1);
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0].reference).toBe('TX-2026-000001');
    expect(result.transactions[0].totalAmount).toBe(17500); // numeric, not string
    expect(result.transactions[0].customer).toBe('Restaurant Dakar');
    expect(result.transactions[0].itemCount).toBe(1);
  });

  it('passes type filter when provided', async () => {
    await queryTransactionsTool.handler({ type: 'SALE', limit: 5 }, mockContext);

    expect(mockContext.services.transactions.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SALE' }),
      baseTenantId,
    );
  });

  it('passes status filter when provided', async () => {
    await queryTransactionsTool.handler({ status: 'CONFIRMED', limit: 10 }, mockContext);

    const firstArg = (mockContext.services.transactions.findAll as jest.Mock).mock.calls[0][0];
    expect(firstArg.status).toBe('CONFIRMED');
  });

  it('passes customerId filter when provided', async () => {
    await queryTransactionsTool.handler({ customerId: 'cust-1', limit: 10 }, mockContext);

    const firstArg = (mockContext.services.transactions.findAll as jest.Mock).mock.calls[0][0];
    expect(firstArg.customerId).toBe('cust-1');
  });

  it('passes from/to strings directly to the filter', async () => {
    await queryTransactionsTool.handler(
      { from: '2026-04-01', to: '2026-04-30', limit: 10 },
      mockContext,
    );

    const firstArg = (mockContext.services.transactions.findAll as jest.Mock).mock.calls[0][0];
    expect(firstArg.from).toBe('2026-04-01');
    expect(firstArg.to).toBe('2026-04-30');
  });

  it('returns null for customer when transaction has no customer', async () => {
    (mockContext.services.transactions.findAll as jest.Mock).mockResolvedValue({
      transactions: [{ ...mockTransaction, customer: null }],
      total: 1,
    });

    const result = (await queryTransactionsTool.handler({ limit: 10 }, mockContext)) as {
      transactions: Array<{ customer: string | null }>;
    };

    expect(result.transactions[0].customer).toBeNull();
  });

  it('rejects limit above 50', () => {
    expect(() => queryTransactionsTool.inputSchema.parse({ limit: 51 })).toThrow();
  });

  it('rejects limit below 1', () => {
    expect(() => queryTransactionsTool.inputSchema.parse({ limit: 0 })).toThrow();
  });
});
