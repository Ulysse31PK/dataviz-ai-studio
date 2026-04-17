import { z } from 'zod';
import { ClaudeTool, ToolContext } from './tool.types';

const inputSchema = z.object({
  metric: z.enum(['revenue', 'top_products', 'top_customers', 'stock_alerts']),
  period: z.enum(['day', 'week', 'month', 'year']).default('month').optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10).optional(),
});

export const getAnalyticsTool: ClaudeTool<z.infer<typeof inputSchema>> = {
  name: 'get_analytics',
  description:
    'Récupère des données analytiques: chiffre d\'affaires par période, top produits, top clients, ou alertes de stock bas.',
  inputSchema,
  anthropicSchema: {
    type: 'object',
    properties: {
      metric: {
        type: 'string',
        enum: ['revenue', 'top_products', 'top_customers', 'stock_alerts'],
        description: 'Type de métrique à récupérer',
      },
      period: {
        type: 'string',
        enum: ['day', 'week', 'month', 'year'],
        description: 'Période pour la métrique revenue',
        default: 'month',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 20,
        default: 10,
        description: 'Nombre de résultats max',
      },
    },
    required: ['metric'],
  },
  async handler(input, ctx: ToolContext) {
    const { analytics } = ctx.services;

    switch (input.metric) {
      case 'revenue':
        return analytics.getRevenue(ctx.tenantId, input.period ?? 'month');
      case 'top_products':
        return analytics.getTopProducts(ctx.tenantId, input.limit ?? 10);
      case 'top_customers':
        return analytics.getTopCustomers(ctx.tenantId, input.limit ?? 10);
      case 'stock_alerts':
        return analytics.getStockAlerts(ctx.tenantId);
    }
  },
};
