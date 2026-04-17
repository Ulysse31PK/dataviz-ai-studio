import { searchProductTool } from './search-product.tool';
import { ToolContext } from './tool.types';

describe('searchProductTool', () => {
  const mockContext = {
    tenantId: 'tenant-1',
    userId: 'user-1',
    conversationId: 'conv-1',
    services: {
      products: {
        findAll: jest.fn().mockResolvedValue({
          products: [
            { id: 'p1', name: 'Thiof', unit: 'kg', unitPrice: '3500', stock: '100', sku: 'FISH-001' },
          ],
          total: 1,
        }),
      },
    },
  } as unknown as ToolContext;

  it('validates input and calls products.findAll', async () => {
    const result = await searchProductTool.handler({ name: 'thiof' }, mockContext);
    expect(Array.isArray(result)).toBe(true);
    expect((result as Array<{ name: string }>)[0].name).toBe('Thiof');
    expect(mockContext.services.products.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'thiof' }),
      'tenant-1',
    );
  });

  it('rejects invalid input', () => {
    expect(() => searchProductTool.inputSchema.parse({ name: '' })).toThrow();
  });
});
