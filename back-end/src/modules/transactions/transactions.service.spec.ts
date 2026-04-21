import { PrismaService } from '@database/prisma.service';
import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Decimal } from '@prisma/client/runtime/client';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { CreateTransactionDto } from './dto/transaction.dto';
import { TransactionsService } from './transactions.service';

const mockUser = {
  sub: 'user-1',
  email: 'user@test.ci',
  roles: ['user'],
  tenantId: 'tenant-1',
};

describe('TransactionsService', () => {
  let service: TransactionsService;
  let prisma: DeepMockProxy<PrismaService>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();
    eventEmitter = { emit: jest.fn() } as unknown as jest.Mocked<EventEmitter2>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get(TransactionsService);
  });

  const mockProduct = {
    id: 'product-1',
    tenantId: 'tenant-1',
    name: 'Thiof',
    stock: new Decimal(100),
    unitPrice: new Decimal(3500),
    isActive: true,
  };

  describe('create', () => {
    const dto: CreateTransactionDto = {
      type: 'SALE',
      items: [{ productId: 'product-1', quantity: 5, unitPrice: 3500 }],
    };

    it('throws NotFoundException if product does not exist', async () => {
      (prisma.client.$transaction as any).mockImplementation(async (fn: (tx: any) => Promise<any>) => {
        const tx = {
          product: { findFirst: jest.fn().mockResolvedValue(null) },
          transaction: { findFirst: jest.fn().mockResolvedValue(null) },
          $queryRaw: jest.fn().mockResolvedValue([]),
        };
        return fn(tx as never);
      });

      await expect(service.create(dto, mockUser as never)).rejects.toThrow(NotFoundException);
    });

    it('throws UnprocessableEntityException for insufficient stock', async () => {
      const lowStockProduct = { ...mockProduct, stock: new Decimal(3) };

      (prisma.client.$transaction as any).mockImplementation(async (fn: (tx: any) => Promise<any>) => {
        const tx = {
          product: { findFirst: jest.fn().mockResolvedValue(lowStockProduct) },
          transaction: { findFirst: jest.fn().mockResolvedValue(null) },
          $queryRaw: jest.fn().mockResolvedValue([]),
        };
        return fn(tx as never);
      });

      await expect(service.create(dto, mockUser as never)).rejects.toThrow(
        UnprocessableEntityException,
      );
    });

    it('creates transaction and decrements stock on SALE', async () => {
      const createdTx = {
        id: 'tx-1',
        reference: 'TX-2026-000001',
        totalAmount: new Decimal(17500),
        items: [],
      };

      (prisma.client.$transaction as any).mockImplementation(async (fn: (tx: any) => Promise<any>) => {
        const tx = {
          product: {
            findFirst: jest.fn().mockResolvedValue(mockProduct),
            update: jest.fn().mockResolvedValue(mockProduct),
          },
          transaction: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(createdTx),
          },
          $queryRaw: jest.fn().mockResolvedValue([]),
        };
        return fn(tx as never);
      });

      const result = await service.create(dto, mockUser as never);
      expect(result.reference).toBe('TX-2026-000001');
      expect(result.totalAmount.toString()).toBe('17500');
    });

    it('calculates correct totalAmount', async () => {
      const multiItemDto: CreateTransactionDto = {
        type: 'SALE',
        items: [
          { productId: 'product-1', quantity: 10, unitPrice: 3500 },
          { productId: 'product-1', quantity: 5, unitPrice: 2000 },
        ],
      };

      const createdTx = {
        id: 'tx-1',
        reference: 'TX-2026-000001',
        totalAmount: new Decimal(45000), // 10*3500 + 5*2000 = 35000+10000
        items: [],
      };

      (prisma.client.$transaction as any).mockImplementation(async (fn: (tx: any) => Promise<any>) => {
        const tx = {
          product: {
            findFirst: jest.fn().mockResolvedValue(mockProduct),
            update: jest.fn().mockResolvedValue(mockProduct),
          },
          transaction: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue(createdTx),
          },
          $queryRaw: jest.fn().mockResolvedValue([]),
        };
        return fn(tx as never);
      });

      const result = await service.create(multiItemDto, mockUser as never);
      expect(result.totalAmount.toNumber()).toBe(45000);
    });
  });
});
