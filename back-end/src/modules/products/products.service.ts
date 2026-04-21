import { JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Decimal } from '@prisma/client/runtime/client';
import { CreateProductDto, ProductFilterDto, UpdateProductDto } from './dto/product.dto';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateProductDto, user: JwtPayload) {
    return this.prisma.client.product.create({
      data: {
        tenantId: user.tenantId,
        name: dto.name,
        sku: dto.sku,
        unit: dto.unit,
        unitPrice: new Decimal(dto.unitPrice),
        stock: dto.stock !== undefined ? new Decimal(dto.stock) : null,
        lowStockThreshold:
          dto.lowStockThreshold !== undefined ? new Decimal(dto.lowStockThreshold) : null,
        category: dto.category,
        isActive: dto.isActive,
      },
    });
  }

  async findAll(filter: ProductFilterDto, tenantId: string) {
    const where: Record<string, unknown> = { tenantId };

    if (filter.isActive !== undefined) where.isActive = filter.isActive;
    if (filter.category) where.category = filter.category;
    if (filter.lowStock) {
      where.stock = { lte: this.prisma.client.product.fields.lowStockThreshold };
    }
    if (filter.search) {
      where.name = { contains: filter.search, mode: 'insensitive' };
    }

    const [products, total] = await Promise.all([
      this.prisma.client.product.findMany({
        where,
        skip: ((filter.page ?? 1) - 1) * (filter.limit ?? 20),
        take: filter.limit ?? 20,
        orderBy: { name: 'asc' },
      }),
      this.prisma.client.product.count({ where }),
    ]);

    return { products, total, page: filter.page ?? 1, limit: filter.limit ?? 20 };
  }

  async findOne(id: string, tenantId: string) {
    const product = await this.prisma.client.product.findFirst({
      where: { id, tenantId },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async update(id: string, dto: UpdateProductDto, tenantId: string) {
    await this.findOne(id, tenantId);

    const product = await this.prisma.client.product.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.unit !== undefined && { unit: dto.unit }),
        ...(dto.unitPrice !== undefined && { unitPrice: new Decimal(dto.unitPrice) }),
        ...(dto.stock !== undefined && { stock: new Decimal(dto.stock) }),
        ...(dto.lowStockThreshold !== undefined && {
          lowStockThreshold: new Decimal(dto.lowStockThreshold),
        }),
        ...(dto.category !== undefined && { category: dto.category }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });

    if (
      product.stock !== null &&
      product.lowStockThreshold !== null &&
      product.stock.lte(product.lowStockThreshold)
    ) {
      this.eventEmitter.emit('product.low_stock', { tenantId, product });
    }

    return product;
  }

  async remove(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    return this.prisma.client.product.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }

  async findByName(name: string, tenantId: string) {
    return this.prisma.client.product.findFirst({
      where: { tenantId, name: { contains: name, mode: 'insensitive' }, isActive: true },
      orderBy: { name: 'asc' },
    });
  }
}
