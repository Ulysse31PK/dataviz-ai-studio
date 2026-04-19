import { searchCustomerTool } from './search-customer.tool';
import { ToolContext } from './tool.types';

const baseTenantId = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockContext = {
  tenantId: baseTenantId,
  userId: 'user-1',
  conversationId: 'conv-1',
  services: {
    customers: {
      findAll: jest.fn(),
      findOrCreateByName: jest.fn(),
    },
  },
} as unknown as ToolContext;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('searchCustomerTool', () => {
  it('calls customers.findAll when createIfNotFound is false (default)', async () => {
    const mockCustomers = [
      { id: 'c1', name: 'Restaurant Dakar', type: 'BUSINESS' },
    ];
    (mockContext.services.customers.findAll as jest.Mock).mockResolvedValue({
      customers: mockCustomers,
      total: 1,
    });

    const result = await searchCustomerTool.handler({ name: 'Dakar', createIfNotFound: false }, mockContext);

    expect(mockContext.services.customers.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'Dakar', page: 1, limit: 5 }),
      baseTenantId,
    );
    expect(Array.isArray(result)).toBe(true);
    expect((result as Array<{ name: string }>)[0].name).toBe('Restaurant Dakar');
  });

  it('calls customers.findOrCreateByName when createIfNotFound is true', async () => {
    const mockCustomer = { id: 'c2', name: 'Nouveau Client', type: 'INDIVIDUAL' };
    (mockContext.services.customers.findOrCreateByName as jest.Mock).mockResolvedValue(mockCustomer);

    const result = await searchCustomerTool.handler(
      { name: 'Nouveau Client', createIfNotFound: true },
      mockContext,
    );

    expect(mockContext.services.customers.findOrCreateByName).toHaveBeenCalledWith(
      'Nouveau Client',
      baseTenantId,
    );
    expect((result as { id: string }).id).toBe('c2');
    expect((result as { created: boolean }).created).toBe(true);
  });

  it('returns mapped customer fields (id, name, type) from findAll', async () => {
    (mockContext.services.customers.findAll as jest.Mock).mockResolvedValue({
      customers: [
        { id: 'c3', name: 'Chez Ahmed', type: 'BUSINESS', email: 'ahmed@email.com' },
      ],
      total: 1,
    });

    const result = (await searchCustomerTool.handler(
      { name: 'Ahmed', createIfNotFound: false },
      mockContext,
    )) as Array<{ id: string; name: string; type: string }>;

    expect(result[0]).toEqual({ id: 'c3', name: 'Chez Ahmed', type: 'BUSINESS' });
    // email should not be in result
    expect((result[0] as Record<string, unknown>).email).toBeUndefined();
  });

  it('returns empty array when no customers found', async () => {
    (mockContext.services.customers.findAll as jest.Mock).mockResolvedValue({
      customers: [],
      total: 0,
    });

    const result = await searchCustomerTool.handler(
      { name: 'Inexistant', createIfNotFound: false },
      mockContext,
    );

    expect(result).toEqual([]);
  });

  it('rejects invalid input (empty name)', () => {
    expect(() => searchCustomerTool.inputSchema.parse({ name: '' })).toThrow();
  });
});
