import { CACHE_KEYS, CACHE_PATTERNS, CACHE_TTL } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { PrismaService } from '@database/prisma.service';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { UsersService } from './users.service';

jest.mock('bcrypt');

const BASE_USER = {
  id: 'user-id',
  email: 'test@example.com',
  name: 'Test User',
  avatar: null,
  password: 'hashed',
  refreshTokenHash: null,
  resetTokenHash: null,
  resetTokenExpiresAt: null,
  loginAttempts: 0,
  lockedUntil: null,
  lastLoginAt: null,
  twoFactorEnabled: false,
  twoFactorSecret: null,
  twoFactorBackupCodes: [],
  deletedAt: null,
  createdBy: null,
  updatedBy: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  userRoles: [{ role: { name: 'user' } }],
};

const CALLER_USER = { sub: 'user-id', email: 'test@example.com', roles: ['user'], tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
const CALLER_ADMIN = { sub: 'admin-id', email: 'admin@example.com', roles: ['admin'], tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };

describe('UsersService', () => {
  let service: UsersService;
  let prisma: DeepMockProxy<PrismaService>;
  let cache: DeepMockProxy<CacheService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: CacheService, useValue: mockDeep<CacheService>() },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get(PrismaService) as DeepMockProxy<PrismaService>;
    cache = module.get(CacheService) as DeepMockProxy<CacheService>;
  });

  describe('findAll', () => {
    it('should return cached result if available', async () => {
      const cached = { data: [], meta: { total: 0, page: 1, limit: 10, lastPage: 0 } };
      cache.get.mockResolvedValue(cached);

      const result = await service.findAll({
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      expect(result).toEqual(cached);
      expect(cache.get).toHaveBeenCalled();
    });

    it('should fetch from DB and cache when cache miss', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client as unknown as Record<string, unknown>).user = {
        findMany: jest.fn().mockResolvedValue([BASE_USER]),
        count: jest.fn().mockResolvedValue(1),
      };
      cache.set.mockResolvedValue(undefined);

      const result = await service.findAll({
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      expect(result.data).toHaveLength(1);
      expect(cache.set).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return user for owner', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER),
      };
      cache.set.mockResolvedValue(undefined);

      const result = await service.findOne('user-id', CALLER_USER);
      expect(result.id).toBe('user-id');
    });

    it('should throw ForbiddenException for non-owner non-admin', async () => {
      const otherCaller = { sub: 'other-id', email: 'other@example.com', roles: ['user'], tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
      await expect(service.findOne('user-id', otherCaller)).rejects.toThrow(ForbiddenException);
    });

    it('should allow admin to access any user', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER),
      };
      cache.set.mockResolvedValue(undefined);

      const result = await service.findOne('user-id', CALLER_ADMIN);
      expect(result.id).toBe('user-id');
    });

    it('should throw NotFoundException when user does not exist', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      await expect(service.findOne('unknown-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const dto = {
      email: 'new@example.com',
      password: 'StrongPass1!',
      name: 'New User',
      roleIds: [],
      tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    };

    it('should create a new user', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ ...BASE_USER, email: dto.email }),
      };
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
      cache.delByPattern.mockResolvedValue(undefined);

      const result = await service.create(dto);
      expect(result.email).toBe(dto.email);
    });

    it('should throw ConflictException if email already exists', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER),
      };

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('should update own profile', async () => {
      cache.get.mockResolvedValue(null);
      const updatedUser = { ...BASE_USER, name: 'Updated' };
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER),
        update: jest.fn().mockResolvedValue(updatedUser),
      };
      cache.set.mockResolvedValue(undefined);
      cache.del.mockResolvedValue(undefined);
      cache.delByPattern.mockResolvedValue(undefined);

      const result = await service.update('user-id', { name: 'Updated' }, CALLER_USER);
      expect(result.name).toBe('Updated');
    });

    it('should throw ForbiddenException when non-owner tries to update', async () => {
      const otherCaller = { sub: 'other-id', email: 'other@example.com', roles: ['user'], tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
      await expect(service.update('user-id', { name: 'x' }, otherCaller)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('remove', () => {
    it('should delete user', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER),
        delete: jest.fn().mockResolvedValue(BASE_USER),
      };
      cache.del.mockResolvedValue(undefined);
      cache.delByPattern.mockResolvedValue(undefined);

      await expect(service.remove('user-id')).resolves.toBeUndefined();
    });
  });

  describe('exportMyData', () => {
    it('should return GDPR export data', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER),
      };

      const result = await service.exportMyData('user-id');
      expect(result).toHaveProperty('exportedAt');
      expect((result.profile as Record<string, unknown>).email).toBe(BASE_USER.email);
    });

    it('should throw NotFoundException for unknown user', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      await expect(service.exportMyData('unknown-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteMyAccount', () => {
    it('should delete own account', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        delete: jest.fn().mockResolvedValue(BASE_USER),
      };
      cache.del.mockResolvedValue(undefined);
      cache.delByPattern.mockResolvedValue(undefined);

      await expect(service.deleteMyAccount('user-id')).resolves.toBeUndefined();
    });
  });
});
