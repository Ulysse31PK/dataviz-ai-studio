import { auditExtension } from '@common/prisma-extensions/audit.extension';
import { softDeleteExtension } from '@common/prisma-extensions/soft-delete.extension';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prism';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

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
  return base.$extends(softDeleteExtension).$extends(auditExtension);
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
