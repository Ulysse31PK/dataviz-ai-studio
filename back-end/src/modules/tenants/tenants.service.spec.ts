import { PrismaService } from '@database/prisma.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { CreateTenantDto, UpdateTenantBrandingDto } from './dto/tenant.dto';
import { TenantsService } from './tenants.service';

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
    });

    it('creates tenant, admin user and subscription in a transaction', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(null);
      prisma.client.role.findUnique
        .mockResolvedValueOnce({ id: 'admin-role-id', name: 'admin' } as never)
        .mockResolvedValueOnce({ id: 'user-role-id', name: 'user' } as never);

      const mockTenant = { id: 'tenant-id', slug: dto.slug };
      const mockAdmin = { id: 'admin-id' };
      prisma.client.$transaction.mockImplementation(async (fn) => {
        const tx = {
          tenant: { create: jest.fn().mockResolvedValue(mockTenant) },
          user: { create: jest.fn().mockResolvedValue(mockAdmin) },
          subscription: { create: jest.fn().mockResolvedValue({}) },
        };
        return fn(tx as never);
      });

      const result = await service.create(dto);
      expect(result.tenant.id).toBe('tenant-id');
      expect(result.adminId).toBe('admin-id');
    });
  });

  describe('findById', () => {
    it('throws NotFoundException if tenant does not exist', async () => {
      prisma.client.tenant.findUnique.mockResolvedValue(null);
      await expect(service.findById('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('returns tenant when found', async () => {
      const tenant = { id: 'tid', slug: 'test', subscription: null };
      prisma.client.tenant.findUnique.mockResolvedValue(tenant as never);
      const result = await service.findById('tid');
      expect(result.id).toBe('tid');
    });
  });

  describe('updateBranding', () => {
    it('updates allowed fields', async () => {
      const dto: UpdateTenantBrandingDto = { name: 'New Name', primaryColor: '#ff0000' };
      const updated = { id: 'tid', name: 'New Name', primaryColor: '#ff0000' };
      prisma.client.tenant.update.mockResolvedValue(updated as never);
      const result = await service.updateBranding('tid', dto);
      expect(result.name).toBe('New Name');
    });
  });
});
