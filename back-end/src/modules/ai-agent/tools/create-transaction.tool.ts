import { z } from 'zod';
import { ClaudeTool, ToolContext } from './tool.types';

const TransactionItemSchema = z.object({
  productId: z.string(),
  quantity: z.number().positive(),
  unitPrice: z.number().positive(),
});

const inputSchema = z.object({
  type: z.enum(['SALE', 'PURCHASE', 'REFUND']).default('SALE'),
  customerId: z.string().optional(),
  items: z.array(TransactionItemSchema).min(1),
  paymentMethod: z.string().optional(),
  occurredAt: z.string().optional().describe('ISO 8601 date-time, defaults to now'),
});

export const createTransactionTool: ClaudeTool<z.infer<typeof inputSchema>> = {
  name: 'create_transaction',
  description:
    'Enregistre une transaction (vente, achat ou remboursement). Vérifie le stock disponible avant la création. Met à jour le stock automatiquement.',
  inputSchema,
  anthropicSchema: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: ['SALE', 'PURCHASE', 'REFUND'],
        description: 'Type de transaction',
        default: 'SALE',
      },
      customerId: { type: 'string', description: 'ID du client (optionnel)' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            productId: { type: 'string' },
            quantity: { type: 'number' },
            unitPrice: { type: 'number' },
          },
          required: ['productId', 'quantity', 'unitPrice'],
        },
        minItems: 1,
      },
      paymentMethod: { type: 'string', description: 'Moyen de paiement (CASH, WAVE, ORANGE_MONEY...)' },
      occurredAt: { type: 'string', description: 'Date/heure ISO 8601, défaut = maintenant' },
    },
    required: ['items'],
  },
  async handler(input, ctx: ToolContext) {
    const mockUser = {
      sub: ctx.userId,
      email: '',
      roles: [],
      tenantId: ctx.tenantId,
    } as never;

    const transaction = await ctx.services.transactions.create(
      {
        type: input.type ?? 'SALE',
        customerId: input.customerId,
        items: input.items,
        paymentMethod: input.paymentMethod,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : undefined,
      },
      mockUser,
      { fromAgent: true, conversationId: ctx.conversationId },
    );

    return {
      id: transaction.id,
      reference: transaction.reference,
      type: transaction.type,
      status: transaction.status,
      totalAmount: Number(transaction.totalAmount),
      occurredAt: transaction.occurredAt,
      itemCount: transaction.items.length,
    };
  },
};
