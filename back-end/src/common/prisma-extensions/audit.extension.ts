import { requestStore } from '@common/middleware/correlation-id.middleware';
import { Prisma } from '@prism';

// Modèles sans champs createdBy/updatedBy
const MODELS_WITHOUT_AUDIT = new Set(['RoleAbility', 'UserRole']);

export const auditExtension = Prisma.defineExtension({
  name: 'audit',
  query: {
    $allModels: {
      async create({ args, query, model }) {
        if (!MODELS_WITHOUT_AUDIT.has(model)) {
          const store = requestStore.getStore();
          const userId = store?.userId;
          if (userId) {
            args.data = { ...args.data, createdBy: userId, updatedBy: userId };
          }
        }
        return query(args);
      },
      async update({ args, query, model }) {
        if (!MODELS_WITHOUT_AUDIT.has(model)) {
          const store = requestStore.getStore();
          const userId = store?.userId;
          if (userId) {
            args.data = { ...args.data, updatedBy: userId };
          }
        }
        return query(args);
      },
      async updateMany({ args, query, model }) {
        if (!MODELS_WITHOUT_AUDIT.has(model)) {
          const store = requestStore.getStore();
          const userId = store?.userId;
          if (userId) {
            args.data = { ...args.data, updatedBy: userId };
          }
        }
        return query(args);
      },
    },
  },
});
