import { PrismaService } from '@database/prisma.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { CustomerType } from '@prism';
import { CreateCustomerDto, CustomerFilterDto, UpdateCustomerDto } from './dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCustomerDto, tenantId: string) {
    return this.prisma.client.customer.create({
      data: {
        tenantId,
        name: dto.name,
        phone: dto.phone,
        email: dto.email,
        type: (dto.type ?? 'INDIVIDUAL') as CustomerType,
        notes: dto.notes,
      },
    });
  }

  async findAll(filter: CustomerFilterDto, tenantId: string) {
    const where: Record<string, unknown> = { tenantId };

    if (filter.type) where.type = filter.type;
    if (filter.search) {
      where.name = { contains: filter.search, mode: 'insensitive' };
    }

    const [customers, total] = await Promise.all([
      this.prisma.client.customer.findMany({
        where,
        skip: ((filter.page ?? 1) - 1) * (filter.limit ?? 20),
        take: filter.limit ?? 20,
        orderBy: { name: 'asc' },
      }),
      this.prisma.client.customer.count({ where }),
    ]);

    return { customers, total, page: filter.page ?? 1, limit: filter.limit ?? 20 };
  }

  async findOne(id: string, tenantId: string) {
    const customer = await this.prisma.client.customer.findFirst({
      where: { id, tenantId },
      include: { transactions: { take: 10, orderBy: { occurredAt: 'desc' } } },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto, tenantId: string) {
    await this.findOne(id, tenantId);
    return this.prisma.client.customer.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.type !== undefined && { type: dto.type as CustomerType }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
    });
  }

  async remove(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    return this.prisma.client.customer.delete({ where: { id } });
  }

  /** Utilisé par le tool Claude — crée le client s'il n'existe pas. */
  async findOrCreateByName(name: string, tenantId: string) {
    const existing = await this.prisma.client.customer.findFirst({
      where: { tenantId, name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) return existing;

    return this.prisma.client.customer.create({
      data: { tenantId, name, type: 'INDIVIDUAL' },
    });
  }
}
