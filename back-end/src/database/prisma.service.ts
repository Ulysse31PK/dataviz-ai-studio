import { auditExtension } from '@common/prisma-extensions/audit.extension';
import { softDeleteExtension } from '@common/prisma-extensions/soft-delete.extension';
import { tenantContext } from '@common/context/tenant.context';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prism';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const TENANT_SCOPED_MODELS = new Set([
  'Product',
  'Customer',
  'Transaction',
  'Conversation',
  'GoogleSheetsConfig',
]);

function createAdapter() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not set');
  }
  const pool = new Pool({ connectionString });
  return new PrismaPg(pool);
}

function createExtendedClient() {
  const adapter = createAdapter();
  const base = new PrismaClient({ adapter });
  return base
    .$extends(softDeleteExtension)
    .$extends(auditExtension)
    .$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            const store = tenantContext.getStore();
            const tenantId = store?.tenantId;

            if (tenantId && model && TENANT_SCOPED_MODELS.has(model)) {
              const readOps = ['findMany', 'findFirst', 'count', 'aggregate', 'groupBy'];
              const writeOps = ['updateMany', 'deleteMany'];

              if (readOps.includes(operation)) {
                (args as Record<string, unknown>).where = {
                  ...((args as Record<string, unknown>).where as object),
                  tenantId,
                };
              } else if (operation === 'create') {
                (args as Record<string, unknown>).data = {
                  ...((args as Record<string, unknown>).data as object),
                  tenantId,
                };
              } else if (writeOps.includes(operation)) {
                (args as Record<string, unknown>).where = {
                  ...((args as Record<string, unknown>).where as object),
                  tenantId,
                };
              }
            }
            return query(args);
          },
        },
      },
    });
}

type ExtendedPrismaClient = ReturnType<typeof createExtendedClient>;

function createWithDeletedClient() {
  const adapter = createAdapter();
  const base = new PrismaClient({ adapter });
  return base.$extends(auditExtension);
}

type WithDeletedClient = ReturnType<typeof createWithDeletedClient>;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private _client: ExtendedPrismaClient;
  // M-01 : instance unique réutilisée — évite de créer un nouveau pool pg à chaque appel.
  private _withDeletedClient: WithDeletedClient;

  constructor() {
    this._client = createExtendedClient();
    this._withDeletedClient = createWithDeletedClient();
  }

  get client(): ExtendedPrismaClient {
    return this._client;
  }

  async onModuleInit() {
    await (this._client as unknown as PrismaClient).$connect();
    this.logger.log('Prisma connected to database');
  }

  async onModuleDestroy() {
    await (this._client as unknown as PrismaClient).$disconnect();
    this.logger.log('Prisma disconnected from database');
  }

  withDeleted(): WithDeletedClient {
    return this._withDeletedClient;
  }
}
