import { z } from 'zod';
import { ClaudeTool, ToolContext } from './tool.types';

const inputSchema = z.object({
  name: z.string().min(1).describe('Nom ou partie du nom du client'),
  createIfNotFound: z.boolean().default(false).describe('Créer le client s\'il n\'existe pas'),
});

export const searchCustomerTool: ClaudeTool<z.infer<typeof inputSchema>> = {
  name: 'search_customer',
  description:
    'Recherche un client par son nom. Si createIfNotFound=true, crée le client automatiquement s\'il n\'existe pas encore.',
  inputSchema,
  anthropicSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Nom ou partie du nom du client' },
      createIfNotFound: {
        type: 'boolean',
        description: 'Créer le client s\'il n\'existe pas',
        default: false,
      },
    },
    required: ['name'],
  },
  async handler(input, ctx: ToolContext) {
    if (input.createIfNotFound) {
      const customer = await ctx.services.customers.findOrCreateByName(input.name, ctx.tenantId);
      return { id: customer.id, name: customer.name, type: customer.type, created: true };
    }

    const result = await ctx.services.customers.findAll(
      { search: input.name, page: 1, limit: 5 },
      ctx.tenantId,
    );
    return result.customers.map((c) => ({ id: c.id, name: c.name, type: c.type }));
  },
};
