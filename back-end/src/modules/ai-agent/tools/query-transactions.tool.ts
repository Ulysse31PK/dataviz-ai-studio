import { z } from 'zod';
import { ClaudeTool, ToolContext } from './tool.types';

const inputSchema = z.object({
  type: z.enum(['SALE', 'PURCHASE', 'REFUND']).optional(),
  status: z.enum(['DRAFT', 'CONFIRMED', 'CANCELLED']).optional(),
  customerId: z.string().optional(),
  from: z.string().optional().describe('Date de début ISO 8601'),
  to: z.string().optional().describe('Date de fin ISO 8601'),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const queryTransactionsTool: ClaudeTool<z.infer<typeof inputSchema>> = {
  name: 'query_transactions',
  description:
    'Consulte les transactions du tenant avec filtres optionnels (période, type, client). Retourne les transactions récentes avec totaux.',
  inputSchema,
  anthropicSchema: {
    type: 'object',
    properties: {
      type: { type: 'string', enum: ['SALE', 'PURCHASE', 'REFUND'] },
      status: { type: 'string', enum: ['DRAFT', 'CONFIRMED', 'CANCELLED'] },
      customerId: { type: 'string' },
      from: { type: 'string', description: 'Date début ISO 8601' },
      to: { type: 'string', description: 'Date fin ISO 8601' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
    },
  },
  async handler(input, ctx: ToolContext) {
    const result = await ctx.services.transactions.findAll(
      {
        type: input.type,
        status: input.status,
        customerId: input.customerId,
        from: input.from ? new Date(input.from) : undefined,
        to: input.to ? new Date(input.to) : undefined,
        page: 1,
        limit: input.limit ?? 10,
      },
      ctx.tenantId,
    );

    return {
      total: result.total,
      transactions: result.transactions.map((t) => ({
        id: t.id,
        reference: t.reference,
        type: t.type,
        status: t.status,
        totalAmount: Number(t.totalAmount),
        occurredAt: t.occurredAt,
        customer: t.customer?.name ?? null,
        itemCount: t.items.length,
      })),
    };
  },
};
