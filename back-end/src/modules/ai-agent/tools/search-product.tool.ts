import { z } from 'zod';
import { ClaudeTool, ToolContext } from './tool.types';

const inputSchema = z.object({
  name: z.string().min(1).describe('Nom ou partie du nom du produit à rechercher'),
});

export const searchProductTool: ClaudeTool<z.infer<typeof inputSchema>> = {
  name: 'search_product',
  description:
    'Recherche un produit dans le catalogue du tenant par son nom (recherche partielle insensible à la casse). Retourne les produits correspondants avec leur prix unitaire et stock.',
  inputSchema,
  anthropicSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Nom ou partie du nom du produit' },
    },
    required: ['name'],
  },
  async handler(input, ctx: ToolContext) {
    const result = await ctx.services.products.findAll(
      { search: input.name, page: 1, limit: 10, isActive: true },
      ctx.tenantId,
    );
    return result.products.map((p) => ({
      id: p.id,
      name: p.name,
      unit: p.unit,
      unitPrice: Number(p.unitPrice),
      stock: p.stock !== null ? Number(p.stock) : null,
      sku: p.sku,
    }));
  },
};
