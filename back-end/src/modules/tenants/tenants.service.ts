import { JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Industry } from '@prism';
import * as bcrypt from 'bcrypt';
import { BCRYPT_SALT_ROUNDS } from '@common/constants';
import { CreateTenantDto, UpdateTenantBrandingDto } from './dto/tenant.dto';

const TRIAL_DAYS = 15;

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTenantDto) {
    const existing = await this.prisma.client.tenant.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException(`Tenant with slug "${dto.slug}" already exists`);
    }

    const passwordHash = await bcrypt.hash(dto.adminPassword, BCRYPT_SALT_ROUNDS);

    const now = new Date();
    const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

    const adminRole = await this.prisma.client.role.findUnique({ where: { name: 'admin' } });
    const userRole = await this.prisma.client.role.findUnique({ where: { name: 'user' } });

    return this.prisma.client.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug: dto.slug,
          name: dto.name,
          industry: dto.industry as Industry,
          currency: dto.currency,
          timezone: dto.timezone,
        },
      });

      const admin = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email: dto.adminEmail,
          password: passwordHash,
          name: dto.adminName,
          ...(adminRole && {
            userRoles: {
              create: [
                { roleId: adminRole.id },
                ...(userRole ? [{ roleId: userRole.id }] : []),
              ],
            },
          }),
        },
      });

      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          plan: 'TRIAL',
          status: 'TRIAL',
          trialEndsAt: trialEnd,
          currentPeriodStart: now,
          currentPeriodEnd: trialEnd,
          monthlyPrice: 0,
          currency: dto.currency,
        },
      });

      return { tenant, adminId: admin.id };
    });
  }

  async findById(id: string) {
    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id },
      include: { subscription: true },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async findBySlug(slug: string) {
    const tenant = await this.prisma.client.tenant.findUnique({
      where: { slug },
      include: { subscription: true },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async findCurrentTenant(user: JwtPayload) {
    return this.findById(user.tenantId);
  }

  async updateBranding(tenantId: string, dto: UpdateTenantBrandingDto) {
    return this.prisma.client.tenant.update({
      where: { id: tenantId },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.logoUrl !== undefined && { logoUrl: dto.logoUrl }),
        ...(dto.primaryColor !== undefined && { primaryColor: dto.primaryColor }),
        ...(dto.currency && { currency: dto.currency }),
        ...(dto.timezone && { timezone: dto.timezone }),
      },
    });
  }

  async list(page: number, limit: number) {
    const [tenants, total] = await Promise.all([
      this.prisma.client.tenant.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          subscription: { select: { plan: true, status: true, trialEndsAt: true, currentPeriodEnd: true } },
        },
      }),
      this.prisma.client.tenant.count(),
    ]);
    return { tenants, total, page, limit };
  }

  async listSubscriptions() {
    const now = new Date();
    const subs = await this.prisma.client.subscription.findMany({
      include: { tenant: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return subs.map((s) => ({
      id: s.id,
      tenantName: s.tenant?.name ?? '—',
      plan: s.plan,
      status: s.status,
      currentPeriodEnd: s.currentPeriodEnd,
      trialEndsAt: s.trialEndsAt,
    }));
  }

  async listUsage() {
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const records = await this.prisma.client.usageRecord.findMany({
      where: { period: { gte: startOfMonth, lt: startOfNextMonth } },
      include: {
        subscription: {
          include: { tenant: { select: { name: true } } },
        },
      },
      orderBy: { messageCount: 'desc' },
    });

    return records.map((r) => ({
      tenantId: r.subscription.tenantId,
      tenantName: r.subscription.tenant?.name ?? '—',
      plan: r.subscription.plan,
      month: r.period instanceof Date ? r.period.toISOString().slice(0, 7) : monthKey,
      messageCount: r.messageCount,
    }));
  }
}
