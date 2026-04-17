import { z } from 'zod';
import { ClaudeTool, ToolContext } from './tool.types';

const inputSchema = z.object({
  type: z.enum(['TRANSACTIONS', 'REVENUE']).default('TRANSACTIONS'),
});

export const generateReportTool: ClaudeTool<z.infer<typeof inputSchema>> = {
  name: 'generate_report',
  description:
    'Génère un rapport PDF (transactions ou revenus) et retourne un ID pour suivre l\'état. Le rapport sera disponible via l\'endpoint /reports/:id.',
  inputSchema,
  anthropicSchema: {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        enum: ['TRANSACTIONS', 'REVENUE'],
        description: 'Type de rapport',
        default: 'TRANSACTIONS',
      },
    },
  },
  async handler(input, ctx: ToolContext) {
    const result = await ctx.services.reports.generateReport(
      ctx.tenantId,
      ctx.userId,
      input.type ?? 'TRANSACTIONS',
    );
    return {
      reportId: result.reportId,
      status: result.status,
      message: 'Le rapport est en cours de génération. Vérifiez son statut avec l\'ID fourni.',
    };
  },
};
