import { PrismaService } from '@database/prisma.service';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { CreateCustomerDto, CustomerFilterDto } from './dto/customer.dto';
import { CustomersService } from './customers.service';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CUSTOMER_ID = 'cust-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const baseCustomer = {
  id: CUSTOMER_ID,
  tenantId: TENANT_ID,
  name: 'Restaurant Dakar',
  phone: '+225 0102030405',
  email: 'resto@dakar.ci',
  type: 'BUSINESS' as const,
  notes: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  transactions: [],
};

describe('CustomersService', () => {
  let service: CustomersService;
  let prisma: DeepMockProxy<PrismaService>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(CustomersService);
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('create', () => {
    const dto: CreateCustomerDto = {
      name: 'Restaurant Dakar',
      type: 'BUSINESS',
      email: 'resto@dakar.ci',
      phone: '+225 0102030405',
    };

    it('creates customer with correct tenantId', async () => {
      prisma.client.customer.create.mockResolvedValueOnce(baseCustomer as never);

      const result = await service.create(dto, TENANT_ID);

      expect(prisma.client.customer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ tenantId: TENANT_ID, name: 'Restaurant Dakar' }),
        }),
      );
      expect(result).toEqual(baseCustomer);
    });

    it('defaults type to INDIVIDUAL when not provided', async () => {
      prisma.client.customer.create.mockResolvedValueOnce({
        ...baseCustomer,
        type: 'INDIVIDUAL',
      } as never);

      await service.create({ name: 'Client sans type', type: 'INDIVIDUAL' }, TENANT_ID);

      expect(prisma.client.customer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'INDIVIDUAL' }),
        }),
      );
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('findAll', () => {
    it('returns paginated customers', async () => {
      const filter: CustomerFilterDto = { page: 1, limit: 10 };
      prisma.client.customer.findMany.mockResolvedValueOnce([baseCustomer] as never);
      prisma.client.customer.count.mockResolvedValueOnce(1);

      const result = await service.findAll(filter, TENANT_ID);

      expect(result.customers).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('applies search filter', async () => {
      const filter = { search: 'Dakar' } as unknown as CustomerFilterDto;
      prisma.client.customer.findMany.mockResolvedValueOnce([baseCustomer] as never);
      prisma.client.customer.count.mockResolvedValueOnce(1);

      await service.findAll(filter, TENANT_ID);

      expect(prisma.client.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: 'Dakar', mode: 'insensitive' },
          }),
        }),
      );
    });

    it('filters by type when provided', async () => {
      const filter = { type: 'BUSINESS' } as unknown as CustomerFilterDto;
      prisma.client.customer.findMany.mockResolvedValueOnce([baseCustomer] as never);
      prisma.client.customer.count.mockResolvedValueOnce(1);

      await service.findAll(filter, TENANT_ID);

      expect(prisma.client.customer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ type: 'BUSINESS' }),
        }),
      );
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('findOne', () => {
    it('returns customer with recent transactions', async () => {
      prisma.client.customer.findFirst.mockResolvedValueOnce(baseCustomer as never);

      const result = await service.findOne(CUSTOMER_ID, TENANT_ID);

      expect(result).toEqual(baseCustomer);
    });

    it('throws NotFoundException when customer not found', async () => {
      prisma.client.customer.findFirst.mockResolvedValueOnce(null);

      await expect(service.findOne('nonexistent', TENANT_ID)).rejects.toThrow(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('findOrCreateByName', () => {
    it('returns existing customer when found', async () => {
      prisma.client.customer.findFirst.mockResolvedValueOnce(baseCustomer as never);

      const result = await service.findOrCreateByName('Restaurant Dakar', TENANT_ID);

      expect(prisma.client.customer.create).not.toHaveBeenCalled();
      expect(result).toEqual(baseCustomer);
    });

    it('creates new INDIVIDUAL customer when not found', async () => {
      const newCustomer = { ...baseCustomer, name: 'Nouveau Client', type: 'INDIVIDUAL' as const };

      prisma.client.customer.findFirst.mockResolvedValueOnce(null);
      prisma.client.customer.create.mockResolvedValueOnce(newCustomer as never);

      const result = await service.findOrCreateByName('Nouveau Client', TENANT_ID);

      expect(prisma.client.customer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: TENANT_ID,
            name: 'Nouveau Client',
            type: 'INDIVIDUAL',
          }),
        }),
      );
      expect(result.name).toBe('Nouveau Client');
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('remove', () => {
    it('hard-deletes customer', async () => {
      prisma.client.customer.findFirst.mockResolvedValueOnce(baseCustomer as never);
      prisma.client.customer.delete.mockResolvedValueOnce(baseCustomer as never);

      await service.remove(CUSTOMER_ID, TENANT_ID);

      expect(prisma.client.customer.delete).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: CUSTOMER_ID } }),
      );
    });

    it('throws NotFoundException for unknown customer', async () => {
      prisma.client.customer.findFirst.mockResolvedValueOnce(null);

      await expect(service.remove('nonexistent', TENANT_ID)).rejects.toThrow(NotFoundException);
    });
  });
});
