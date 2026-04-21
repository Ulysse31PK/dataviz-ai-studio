import { JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { CreateTenantDto, UpdateTenantBrandingDto } from './dto/tenant.dto';
import { TenantsService } from './tenants.service';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ADMIN_ID = 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockUser: JwtPayload = {
  sub: ADMIN_ID,
  email: 'admin@test.ci',
  roles: ['admin'],
  tenantId: TENANT_ID,
  jti: 'jti-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

const baseTenant = {
  id: TENANT_ID,
  slug: 'test-tenant',
  name: 'Test Tenant',
  industry: 'FISHERY',
  currency: 'XOF',
  timezone: 'Africa/Abidjan',
  logoUrl: null,
  primaryColor: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  subscription: null,
};

describe('TenantsService', () => {
  let service: TenantsService;
  let prisma: DeepMockProxy<PrismaService>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(TenantsService);
  });

  // ── create ─────────────────────────────────────────────────────────────────

  describe('create', () => {
    const dto: CreateTenantDto = {
      slug: 'test-tenant',
      name: 'Test Tenant',
      industry: 'FISHERY',
      currency: 'XOF',
      timezone: 'Africa/Abidjan',
      adminEmail: 'admin@test.ci',
      adminName: 'Admin Test',
      adminPassword: 'Admin1234!',
    };

    it('throws ConflictException if slug already taken', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue({ id: 'existing' } as never);
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      expect(prisma.client.$transaction).not.toHaveBeenCalled();
    });

    it('creates tenant, admin user and subscription inside a transaction', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(null);
      prisma.client.role.findUnique
        .mockResolvedValueOnce({ id: 'admin-role-id', name: 'admin' } as never)
        .mockResolvedValueOnce({ id: 'user-role-id', name: 'user' } as never);

      const mockTenant = { id: TENANT_ID, slug: dto.slug };
      const mockAdmin = { id: ADMIN_ID };
      const txMock = {
        tenant: { create: jest.fn().mockResolvedValue(mockTenant) },
        user: { create: jest.fn().mockResolvedValue(mockAdmin) },
        subscription: { create: jest.fn().mockResolvedValue({}) },
      };
      (prisma.client.$transaction as any).mockImplementation(async (fn: (tx: any) => Promise<any>) => fn(txMock as never));

      const result = await service.create(dto);

      expect(result.tenant.id).toBe(TENANT_ID);
      expect(result.adminId).toBe(ADMIN_ID);

      // tenant created with correct fields
      expect(txMock.tenant.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ slug: dto.slug, industry: 'FISHERY', currency: 'XOF' }),
        }),
      );

      // admin user linked to tenant
      expect(txMock.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ tenantId: TENANT_ID, email: dto.adminEmail }),
        }),
      );

      // subscription TRIAL created
      expect(txMock.subscription.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ tenantId: TENANT_ID, plan: 'TRIAL', status: 'TRIAL', monthlyPrice: 0 }),
        }),
      );
    });

    it('creates tenant without admin role if roles are absent', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(null);
      prisma.client.role.findUnique
        .mockResolvedValueOnce(null) // no admin role
        .mockResolvedValueOnce(null); // no user role

      const mockTenant = { id: TENANT_ID, slug: dto.slug };
      const mockAdmin = { id: ADMIN_ID };
      const txMock = {
        tenant: { create: jest.fn().mockResolvedValue(mockTenant) },
        user: { create: jest.fn().mockResolvedValue(mockAdmin) },
        subscription: { create: jest.fn().mockResolvedValue({}) },
      };
      (prisma.client.$transaction as any).mockImplementation(async (fn: (tx: any) => Promise<any>) => fn(txMock as never));

      const result = await service.create(dto);
      expect(result.adminId).toBe(ADMIN_ID);
      // user.create called without userRoles when roles are null
      expect(txMock.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ userRoles: expect.anything() }),
        }),
      );
    });
  });

  // ── findById ───────────────────────────────────────────────────────────────

  describe('findById', () => {
    it('throws NotFoundException when tenant does not exist', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(null);
      await expect(service.findById('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('returns tenant when found', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(baseTenant as never);
      const result = await service.findById(TENANT_ID);
      expect(result.id).toBe(TENANT_ID);
    });
  });

  // ── findBySlug ─────────────────────────────────────────────────────────────

  describe('findBySlug', () => {
    it('throws NotFoundException when slug does not exist', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(null);
      await expect(service.findBySlug('missing-slug')).rejects.toThrow(NotFoundException);
    });

    it('returns tenant by slug', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(baseTenant as never);
      const result = await service.findBySlug('test-tenant');
      expect(result.slug).toBe('test-tenant');
      expect(prisma.client.tenant.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { slug: 'test-tenant' } }),
      );
    });
  });

  // ── findCurrentTenant ──────────────────────────────────────────────────────

  describe('findCurrentTenant', () => {
    it('delegates to findById with user.tenantId', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(baseTenant as never);
      const result = await service.findCurrentTenant(mockUser);
      expect(result.id).toBe(TENANT_ID);
      expect(prisma.client.tenant.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: TENANT_ID } }),
      );
    });
  });

  // ── updateBranding ─────────────────────────────────────────────────────────

  describe('updateBranding', () => {
    it('updates only provided fields', async () => {
      const dto: UpdateTenantBrandingDto = { name: 'New Name', primaryColor: '#ff0000' };
      const updated = { ...baseTenant, name: 'New Name', primaryColor: '#ff0000' };
      prisma.client.tenant.update.mockResolvedValue(updated as never);

      const result = await service.updateBranding(TENANT_ID, dto);
      expect(result.name).toBe('New Name');
      expect(result.primaryColor).toBe('#ff0000');
      expect(prisma.client.tenant.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: TENANT_ID },
          data: expect.objectContaining({ name: 'New Name', primaryColor: '#ff0000' }),
        }),
      );
    });

    it('does not include undefined fields in the update data', async () => {
      const dto: UpdateTenantBrandingDto = { currency: 'EUR' };
      prisma.client.tenant.update.mockResolvedValue({ ...baseTenant, currency: 'EUR' } as never);

      await service.updateBranding(TENANT_ID, dto);
      const callArgs = prisma.client.tenant.update.mock.calls[0][0];
      // name is undefined in dto → should NOT appear in data
      expect(callArgs.data).not.toHaveProperty('name');
    });
  });

  // ── list ───────────────────────────────────────────────────────────────────

  describe('list', () => {
    it('returns paginated tenants and total count', async () => {
      prisma.client.tenant.findMany.mockResolvedValue([baseTenant] as never);
      prisma.client.tenant.count.mockResolvedValue(1);

      const result = await service.list(1, 10);
      expect(result.tenants).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
    });

    it('applies correct skip/take for page 2', async () => {
      prisma.client.tenant.findMany.mockResolvedValue([] as never);
      prisma.client.tenant.count.mockResolvedValue(0);

      await service.list(2, 5);
      expect(prisma.client.tenant.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 5, take: 5 }),
      );
    });

    it('returns empty array when no tenants', async () => {
      prisma.client.tenant.findMany.mockResolvedValue([] as never);
      prisma.client.tenant.count.mockResolvedValue(0);

      const result = await service.list(1, 10);
      expect(result.tenants).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  // ── listSubscriptions ──────────────────────────────────────────────────────

  describe('listSubscriptions', () => {
    it('maps subscriptions with tenant name', async () => {
      const now = new Date();
      prisma.client.subscription.findMany.mockResolvedValue([
        {
          id: 'sub-1',
          plan: 'BASIC',
          status: 'ACTIVE',
          currentPeriodEnd: now,
          trialEndsAt: null,
          createdAt: now,
          tenant: { name: 'La Maison du Poisson' },
        },
      ] as never);

      const result = await service.listSubscriptions();
      expect(result).toHaveLength(1);
      expect(result[0].tenantName).toBe('La Maison du Poisson');
      expect(result[0].plan).toBe('BASIC');
      expect(result[0].status).toBe('ACTIVE');
    });

    it('uses "—" when tenant name is missing', async () => {
      prisma.client.subscription.findMany.mockResolvedValue([
        {
          id: 'sub-1',
          plan: 'TRIAL',
          status: 'TRIAL',
          currentPeriodEnd: new Date(),
          trialEndsAt: new Date(),
          createdAt: new Date(),
          tenant: null,
        },
      ] as never);

      const result = await service.listSubscriptions();
      expect(result[0].tenantName).toBe('—');
    });
  });

  // ── listUsage ──────────────────────────────────────────────────────────────

  describe('listUsage', () => {
    it('returns usage records with tenant info sorted by message count', async () => {
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const periodDate = new Date(now.getFullYear(), now.getMonth(), 1);

      prisma.client.usageRecord.findMany.mockResolvedValue([
        {
          messageCount: 450,
          period: periodDate,
          subscription: {
            tenantId: TENANT_ID,
            plan: 'BASIC',
            tenant: { name: 'La Maison du Poisson' },
          },
        },
      ] as never);

      const result = await service.listUsage();
      expect(result).toHaveLength(1);
      expect(result[0].tenantName).toBe('La Maison du Poisson');
      expect(result[0].messageCount).toBe(450);
      expect(result[0].month).toBe(monthKey);

      // query scoped to current month using date range
      expect(prisma.client.usageRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ period: expect.any(Object) }) }),
      );
    });

    it('uses "—" when tenant is null', async () => {
      prisma.client.usageRecord.findMany.mockResolvedValue([
        {
          messageCount: 0,
          period: new Date('2026-04-01'),
          subscription: {
            tenantId: TENANT_ID,
            plan: 'TRIAL',
            tenant: null,
          },
        },
      ] as never);

      const result = await service.listUsage();
      expect(result[0].tenantName).toBe('—');
    });
  });
});
