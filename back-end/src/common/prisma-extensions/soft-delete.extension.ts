import { Prisma } from '@prism';

/** Whitelist: only these models have a `deletedAt` field. All others skip soft-delete. */
const MODELS_WITH_SOFT_DELETE = new Set([
  'User',
  'Tenant',
  'Product',
]);

function hasSoftDelete(model: string): boolean {
  return MODELS_WITH_SOFT_DELETE.has(model);
}

export const softDeleteExtension = Prisma.defineExtension({
  name: 'softDelete',
  query: {
    $allModels: {
      async findMany({ args, query, model }) {
        if (hasSoftDelete(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
      async findFirst({ args, query, model }) {
        if (hasSoftDelete(model)) {
          args.where = { ...args.where, deletedAt: null };
        }
        return query(args);
      },
      async findUnique({ args, query, model }) {
        if (hasSoftDelete(model)) {
          args.where = { ...args.where, deletedAt: null } as typeof args.where;
        }
        return query(args);
      },
      async delete({ args, model, query: _query }) {
        if (!hasSoftDelete(model)) return _query(args);
        const ctx = Prisma.getExtensionContext(this) as Record<string, unknown>;
        if (ctx[model] === undefined) {
          throw new Error(
            `softDeleteExtension: model "${model}" not found in extension context. Hard-delete aborted to prevent data loss.`,
          );
        }
        return (ctx[model] as { update: (args: unknown) => Promise<unknown> }).update({
          where: args.where,
          data: { deletedAt: new Date() },
        });
      },
      async deleteMany({ args, model, query: _query }) {
        if (!hasSoftDelete(model)) return _query(args);
        const ctx = Prisma.getExtensionContext(this) as Record<string, unknown>;
        if (ctx[model] === undefined) {
          throw new Error(
            `softDeleteExtension: model "${model}" not found in extension context. Hard-delete aborted to prevent data loss.`,
          );
        }
        return (ctx[model] as { updateMany: (args: unknown) => Promise<unknown> }).updateMany({
          where: args.where,
          data: { deletedAt: new Date() },
        });
      },
    },
  },
});
