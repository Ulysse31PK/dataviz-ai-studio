import { JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Decimal } from '@prisma/client/runtime/client';
import { CreateTransactionDto, TransactionFilterDto } from './dto/transaction.dto';

interface CreateOpts {
  fromAgent?: boolean;
  conversationId?: string;
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateTransactionDto, user: JwtPayload, opts: CreateOpts = {}) {
    const tenantId = user.tenantId;

    const transaction = await this.prisma.client.$transaction(async (tx) => {
      // 1. Vérifier existence produits + stock
      for (const item of dto.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, tenantId, isActive: true },
        });
        if (!product) {
          throw new NotFoundException(`Product ${item.productId} not found`);
        }
        if (dto.type === 'SALE' && product.stock !== null) {
          const qty = new Decimal(item.quantity);
          if (product.stock.lt(qty)) {
            throw new UnprocessableEntityException(
              `Insufficient stock for "${product.name}" (available: ${product.stock}, requested: ${item.quantity})`,
            );
          }
        }
      }

      // 2. Calculer totaux
      const itemsData = dto.items.map((i) => {
        const qty = new Decimal(i.quantity);
        const price = new Decimal(i.unitPrice);
        return {
          productId: i.productId,
          quantity: qty,
          unitPrice: price,
          subtotal: qty.mul(price),
        };
      });
      const totalAmount = itemsData.reduce(
        (sum, i) => sum.add(i.subtotal),
        new Decimal(0),
      );

      // 3. Générer référence atomique
      const reference = await this.generateReference(tx, tenantId);

      // 4. Créer transaction
      const created = await tx.transaction.create({
        data: {
          tenantId,
          reference,
          type: dto.type,
          status: 'CONFIRMED',
          customerId: dto.customerId,
          totalAmount,
          paymentMethod: dto.paymentMethod,
          occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
          createdBy: user.sub,
          createdByAgent: opts.fromAgent ?? false,
          conversationId: opts.conversationId ?? dto.conversationId,
          items: { create: itemsData },
        },
        include: { items: true },
      });

      // 5. Décrémenter stock si SALE
      if (dto.type === 'SALE') {
        for (const item of dto.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { decrement: new Decimal(item.quantity) } },
          });
        }
      }
      // Incrémenter stock si PURCHASE
      if (dto.type === 'PURCHASE') {
        for (const item of dto.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: new Decimal(item.quantity) } },
          });
        }
      }

      return created;
    });

    this.eventEmitter.emit('transaction.created', { tenantId, transaction });
    return transaction;
  }

  async findAll(filter: TransactionFilterDto, tenantId: string) {
    const where: Record<string, unknown> = { tenantId };

    if (filter.type) where.type = filter.type;
    if (filter.status) where.status = filter.status;
    if (filter.customerId) where.customerId = filter.customerId;
    if (filter.from || filter.to) {
      where.occurredAt = {
        ...(filter.from && { gte: new Date(filter.from) }),
        ...(filter.to && { lte: new Date(filter.to) }),
      };
    }

    const [transactions, total] = await Promise.all([
      this.prisma.client.transaction.findMany({
        where,
        skip: ((filter.page ?? 1) - 1) * (filter.limit ?? 20),
        take: filter.limit ?? 20,
        orderBy: { occurredAt: 'desc' },
        include: {
          customer: { select: { id: true, name: true } },
          items: { include: { product: { select: { id: true, name: true, unit: true } } } },
        },
      }),
      this.prisma.client.transaction.count({ where }),
    ]);

    return { transactions, total, page: filter.page ?? 1, limit: filter.limit ?? 20 };
  }

  async findOne(id: string, tenantId: string) {
    const tx = await this.prisma.client.transaction.findFirst({
      where: { id, tenantId },
      include: {
        customer: true,
        items: { include: { product: true } },
      },
    });
    if (!tx) throw new NotFoundException('Transaction not found');
    return tx;
  }

  async cancel(id: string, tenantId: string) {
    const transaction = await this.findOne(id, tenantId);

    if (transaction.status === 'CANCELLED') {
      throw new UnprocessableEntityException('Transaction is already cancelled');
    }

    return this.prisma.client.$transaction(async (tx) => {
      // Restore stock if was a SALE
      if (transaction.type === 'SALE') {
        for (const item of transaction.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      return tx.transaction.update({
        where: { id },
        data: { status: 'CANCELLED' },
      });
    });
  }

  private async generateReference(
    tx: Parameters<Parameters<typeof this.prisma.client.$transaction>[0]>[0],
    tenantId: string,
  ): Promise<string> {
    const year = new Date().getFullYear();

    // Use advisory lock per tenant to ensure sequential references
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}))`;

    const lastTx = await tx.transaction.findFirst({
      where: { tenantId, reference: { startsWith: `TX-${year}-` } },
      orderBy: { reference: 'desc' },
    });

    let seq = 1;
    if (lastTx) {
      const parts = lastTx.reference.split('-');
      seq = parseInt(parts[2] ?? '0', 10) + 1;
    }

    return `TX-${year}-${String(seq).padStart(6, '0')}`;
  }
}
