import { PrismaService } from '@database/prisma.service';
import { NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Decimal } from '@prisma/client/runtime/client';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { CreateProductDto, ProductFilterDto, UpdateProductDto } from './dto/product.dto';
import { ProductsService } from './products.service';

const TENANT_ID = 'tenant-aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PRODUCT_ID = 'product-aaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockUser = {
  sub: 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'admin@test.ci',
  roles: ['admin'],
  tenantId: TENANT_ID,
  jti: 'jti-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

const baseProduct = {
  id: PRODUCT_ID,
  tenantId: TENANT_ID,
  name: 'Thiof entier',
  sku: 'THIOF-001',
  unit: 'kg',
  unitPrice: new Decimal(3500),
  stock: new Decimal(50),
  lowStockThreshold: new Decimal(10),
  category: 'Poissons',
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  transactionItems: [],
};

describe('ProductsService', () => {
  let service: ProductsService;
  let prisma: DeepMockProxy<PrismaService>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();
    eventEmitter = { emit: jest.fn() } as unknown as jest.Mocked<EventEmitter2>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get(ProductsService);
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('create', () => {
    const dto: CreateProductDto = {
      name: 'Thiof entier',
      unit: 'kg',
      unitPrice: 3500,
      stock: 50,
      lowStockThreshold: 10,
      category: 'Poissons',
      isActive: true,
    };

    it('creates a product with correct data', async () => {
      prisma.client.product.create.mockResolvedValueOnce(baseProduct as never);

      const result = await service.create(dto, mockUser);

      expect(prisma.client.product.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: TENANT_ID,
            name: 'Thiof entier',
            unit: 'kg',
          }),
        }),
      );
      expect(result).toEqual(baseProduct);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('findAll', () => {
    it('returns paginated products with total count', async () => {
      const filter: ProductFilterDto = { page: 1, limit: 10 };
      prisma.client.product.findMany.mockResolvedValueOnce([baseProduct] as never);
      prisma.client.product.count.mockResolvedValueOnce(1);

      const result = await service.findAll(filter, TENANT_ID);

      expect(result.products).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
    });

    it('applies search filter case-insensitively', async () => {
      const filter = { search: 'Thiof' } as unknown as ProductFilterDto;
      prisma.client.product.findMany.mockResolvedValueOnce([baseProduct] as never);
      prisma.client.product.count.mockResolvedValueOnce(1);

      await service.findAll(filter, TENANT_ID);

      expect(prisma.client.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: 'Thiof', mode: 'insensitive' },
          }),
        }),
      );
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('findOne', () => {
    it('returns product when found', async () => {
      prisma.client.product.findFirst.mockResolvedValueOnce(baseProduct as never);

      const result = await service.findOne(PRODUCT_ID, TENANT_ID);

      expect(result).toEqual(baseProduct);
      expect(prisma.client.product.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: PRODUCT_ID, tenantId: TENANT_ID } }),
      );
    });

    it('throws NotFoundException when product not found', async () => {
      prisma.client.product.findFirst.mockResolvedValueOnce(null);

      await expect(service.findOne('nonexistent', TENANT_ID)).rejects.toThrow(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('update', () => {
    it('updates product fields', async () => {
      const dto: UpdateProductDto = { name: 'Thiof fumé', unitPrice: 4200 };
      const updatedProduct = {
        ...baseProduct,
        name: 'Thiof fumé',
        unitPrice: new Decimal(4200),
      };

      prisma.client.product.findFirst.mockResolvedValueOnce(baseProduct as never);
      prisma.client.product.update.mockResolvedValueOnce(updatedProduct as never);

      const result = await service.update(PRODUCT_ID, dto, TENANT_ID);

      expect(result.name).toBe('Thiof fumé');
    });

    it('emits product.low_stock when stock falls below threshold', async () => {
      const dto: UpdateProductDto = { stock: 5 }; // below threshold of 10
      const updatedProduct = {
        ...baseProduct,
        stock: new Decimal(5), // lte lowStockThreshold(10)
      };

      prisma.client.product.findFirst.mockResolvedValueOnce(baseProduct as never);
      prisma.client.product.update.mockResolvedValueOnce(updatedProduct as never);

      await service.update(PRODUCT_ID, dto, TENANT_ID);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'product.low_stock',
        expect.objectContaining({ tenantId: TENANT_ID }),
      );
    });

    it('does NOT emit product.low_stock when stock is above threshold', async () => {
      const dto: UpdateProductDto = { stock: 50 }; // above threshold
      const updatedProduct = { ...baseProduct, stock: new Decimal(50) };

      prisma.client.product.findFirst.mockResolvedValueOnce(baseProduct as never);
      prisma.client.product.update.mockResolvedValueOnce(updatedProduct as never);

      await service.update(PRODUCT_ID, dto, TENANT_ID);

      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('throws NotFoundException for unknown product', async () => {
      prisma.client.product.findFirst.mockResolvedValueOnce(null);

      await expect(service.update('nonexistent', {}, TENANT_ID)).rejects.toThrow(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('remove', () => {
    it('soft-deletes product by setting deletedAt and isActive=false', async () => {
      const softDeleted = { ...baseProduct, deletedAt: new Date(), isActive: false };

      prisma.client.product.findFirst.mockResolvedValueOnce(baseProduct as never);
      prisma.client.product.update.mockResolvedValueOnce(softDeleted as never);

      const result = await service.remove(PRODUCT_ID, TENANT_ID);

      expect(prisma.client.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isActive: false }),
        }),
      );
      expect(result.isActive).toBe(false);
    });

    it('throws NotFoundException for unknown product', async () => {
      prisma.client.product.findFirst.mockResolvedValueOnce(null);

      await expect(service.remove('nonexistent', TENANT_ID)).rejects.toThrow(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('findByName', () => {
    it('returns product matching name (case-insensitive)', async () => {
      prisma.client.product.findFirst.mockResolvedValueOnce(baseProduct as never);

      const result = await service.findByName('thiof', TENANT_ID);

      expect(prisma.client.product.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: 'thiof', mode: 'insensitive' },
            isActive: true,
          }),
        }),
      );
      expect(result).toEqual(baseProduct);
    });

    it('returns null when no product matches', async () => {
      prisma.client.product.findFirst.mockResolvedValueOnce(null);

      const result = await service.findByName('banane', TENANT_ID);

      expect(result).toBeNull();
    });
  });
});
