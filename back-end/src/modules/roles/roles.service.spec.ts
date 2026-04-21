import { CACHE_KEYS } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { PrismaService } from '@database/prisma.service';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { RolesService } from './roles.service';

const BASE_ROLE = {
  id: 'role-id',
  name: 'content_editor',
  label: 'Content Editor',
  description: null,
  isSystem: false,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  roleAbilities: [],
};

const SYSTEM_ROLE = {
  ...BASE_ROLE,
  id: 'system-role-id',
  name: 'super_admin',
  label: 'Super Admin',
  isSystem: true,
};

describe('RolesService', () => {
  let service: RolesService;
  let prisma: DeepMockProxy<PrismaService>;
  let cache: DeepMockProxy<CacheService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: CacheService, useValue: mockDeep<CacheService>() },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
    prisma = module.get(PrismaService) as DeepMockProxy<PrismaService>;
    cache = module.get(CacheService) as DeepMockProxy<CacheService>;
  });

  describe('findAll()', () => {
    it('should return a list of roles', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findMany: jest.fn().mockResolvedValue([BASE_ROLE]),
      };

      const result = await service.findAll();

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe(BASE_ROLE.name);
    });

    it('should return an empty list when no roles exist', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findMany: jest.fn().mockResolvedValue([]),
      };

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('findOne()', () => {
    it('should return a role when it exists', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(BASE_ROLE),
      };

      const result = await service.findOne('role-id');

      expect(result.id).toBe('role-id');
      expect(result.name).toBe(BASE_ROLE.name);
    });

    it('should throw NotFoundException if the role does not exist', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      await expect(service.findOne('unknown-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create()', () => {
    const dto = { name: 'content_editor', label: 'Content Editor', description: null };

    it('should create a role and return it', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(BASE_ROLE),
      };

      const result = await service.create(dto);

      expect(result.name).toBe(dto.name);
    });

    it('should throw ConflictException if role name already exists', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(BASE_ROLE),
      };

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });
  });

  describe('remove()', () => {
    it('should throw NotFoundException if the role does not exist', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      await expect(service.remove('unknown-id')).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if isSystem = true', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue({ ...SYSTEM_ROLE, userRoles: [] }),
      };

      await expect(service.remove('system-role-id')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if users are assigned to the role', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue({
          ...BASE_ROLE,
          isSystem: false,
          userRoles: [{ userId: 'user-1', roleId: BASE_ROLE.id }],
        }),
      };

      await expect(service.remove('role-id')).rejects.toThrow(BadRequestException);
    });

    it('should delete the role and invalidate cache when valid', async () => {
      const mockDelete = jest.fn().mockResolvedValue(BASE_ROLE);
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue({ ...BASE_ROLE, userRoles: [] }),
        delete: mockDelete,
      };
      cache.del.mockResolvedValue(undefined);

      await service.remove('role-id');

      expect(mockDelete).toHaveBeenCalledWith({ where: { id: 'role-id' } });
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.roleAbilities(BASE_ROLE.name));
    });
  });

  describe('assignAbilities()', () => {
    it('should throw NotFoundException if role does not exist', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      await expect(
        service.assignAbilities('unknown-id', { abilityIds: ['ability-uuid-1'] }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if some abilityIds do not exist', async () => {
      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue({ id: 'role-id', name: 'content_editor' }),
      };
      (prisma.client as unknown as Record<string, unknown>).ability = {
        count: jest.fn().mockResolvedValue(0),
      };

      await expect(
        service.assignAbilities('role-id', { abilityIds: ['non-existent-uuid'] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should replace abilities, invalidate cache and return updated role', async () => {
      const abilityIds = ['ability-uuid-1', 'ability-uuid-2'];
      const mockDeleteMany = jest.fn().mockResolvedValue({ count: 0 });
      const mockCreateMany = jest.fn().mockResolvedValue({ count: 2 });

      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 'role-id', name: 'content_editor' })
          .mockResolvedValueOnce(BASE_ROLE),
      };
      (prisma.client as unknown as Record<string, unknown>).ability = {
        count: jest.fn().mockResolvedValue(2),
      };
      (prisma.client as unknown as Record<string, unknown>).roleAbility = {
        deleteMany: mockDeleteMany,
        createMany: mockCreateMany,
      };
      // Make $transaction execute the callback with prisma.client as the tx proxy
      (prisma.client.$transaction as jest.Mock).mockImplementation(
        (cb: (tx: unknown) => Promise<unknown>) => cb(prisma.client),
      );
      cache.del.mockResolvedValue(undefined);

      const result = await service.assignAbilities('role-id', { abilityIds });

      expect(mockDeleteMany).toHaveBeenCalledWith({ where: { roleId: 'role-id' } });
      expect(mockCreateMany).toHaveBeenCalledWith({
        data: abilityIds.map((abilityId) => ({ roleId: 'role-id', abilityId })),
      });
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.roleAbilities('content_editor'));
      expect(result.id).toBe('role-id');
    });

    it('should work with an empty abilityIds list (removes all abilities)', async () => {
      const mockDeleteMany = jest.fn().mockResolvedValue({ count: 2 });

      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 'role-id', name: 'content_editor' })
          .mockResolvedValueOnce(BASE_ROLE),
      };
      (prisma.client as unknown as Record<string, unknown>).roleAbility = {
        deleteMany: mockDeleteMany,
      };
      // Make $transaction execute the callback with prisma.client as the tx proxy
      (prisma.client.$transaction as jest.Mock).mockImplementation(
        (cb: (tx: unknown) => Promise<unknown>) => cb(prisma.client),
      );
      cache.del.mockResolvedValue(undefined);

      const result = await service.assignAbilities('role-id', { abilityIds: [] });

      expect(mockDeleteMany).toHaveBeenCalledWith({ where: { roleId: 'role-id' } });
      expect(result.id).toBe('role-id');
    });
  });
});
