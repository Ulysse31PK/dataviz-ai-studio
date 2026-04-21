import { CACHE_KEYS } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { PrismaService } from '@database/prisma.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { AbilitiesService } from './abilities.service';
import { CreateAbilityDto } from './dto/abilities.dto';

const mockAbility = {
  id: 'ability-uuid-123',
  name: 'read:user',
  action: 'read',
  subject: 'User',
  fields: [],
  conditions: null,
  description: 'Read user data',
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
};

// The service maps Date fields to ISO strings before returning
const mockAbilityResponse = {
  ...mockAbility,
  createdAt: mockAbility.createdAt.toISOString(),
  updatedAt: mockAbility.updatedAt.toISOString(),
};

describe('AbilitiesService', () => {
  let service: AbilitiesService;
  let prisma: DeepMockProxy<PrismaService>;
  let cache: DeepMockProxy<CacheService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AbilitiesService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: CacheService, useValue: mockDeep<CacheService>() },
      ],
    }).compile();

    service = module.get<AbilitiesService>(AbilitiesService);
    prisma = module.get(PrismaService);
    cache = module.get(CacheService);
  });

  describe('findAll()', () => {
    it('should return cached abilities when cache hit', async () => {
      const cached = [mockAbility];
      cache.get.mockResolvedValue(cached);

      const result = await service.findAll();

      expect(cache.get).toHaveBeenCalledWith(CACHE_KEYS.abilities());
      expect(prisma.client.ability.findMany).not.toHaveBeenCalled();
      expect(result).toEqual(cached);
    });

    it('should fetch from DB and cache when cache miss', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client.ability.findMany as jest.Mock).mockResolvedValue([mockAbility]);
      cache.set.mockResolvedValue(undefined);

      const result = await service.findAll();

      expect(cache.get).toHaveBeenCalledWith(CACHE_KEYS.abilities());
      expect(prisma.client.ability.findMany).toHaveBeenCalled();
      expect(cache.set).toHaveBeenCalledWith(CACHE_KEYS.abilities(), [mockAbilityResponse], 600);
      expect(result).toEqual([mockAbilityResponse]);
    });

    it('should return empty array from DB when no abilities exist', async () => {
      cache.get.mockResolvedValue(null);
      (prisma.client.ability.findMany as jest.Mock).mockResolvedValue([]);
      cache.set.mockResolvedValue(undefined);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('create()', () => {
    const createDto: CreateAbilityDto = {
      name: 'read:user',
      action: 'read',
      subject: 'User',
      fields: [],
      conditions: null,
      description: 'Read user data',
    };

    it('should throw ConflictException when ability name already exists', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(mockAbility);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createDto)).rejects.toThrow(
        `Ability "${createDto.name}" already exists`,
      );
    });

    it('should create ability and invalidate cache on success', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.client.ability.create as jest.Mock).mockResolvedValue(mockAbility);
      cache.del.mockResolvedValue(undefined);

      const result = await service.create(createDto);

      expect(prisma.client.ability.create).toHaveBeenCalled();
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.abilities());
      expect(result).toEqual(mockAbilityResponse);
    });

    it('should not call create when ability already exists', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(mockAbility);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      expect(prisma.client.ability.create).not.toHaveBeenCalled();
    });
  });

  describe('remove()', () => {
    it('should throw NotFoundException when ability does not exist', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.remove('non-existent-id')).rejects.toThrow(NotFoundException);
      await expect(service.remove('non-existent-id')).rejects.toThrow('Ability not found');
    });

    it('should delete ability and invalidate cache on success', async () => {
      const abilityWithRoles = {
        ...mockAbility,
        roleAbilities: [{ role: { name: 'admin' } }, { role: { name: 'content_editor' } }],
      };
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(abilityWithRoles);
      (prisma.client.ability.delete as jest.Mock).mockResolvedValue(mockAbility);
      cache.del.mockResolvedValue(undefined);

      await service.remove(mockAbility.id);

      expect(prisma.client.ability.delete).toHaveBeenCalledWith({ where: { id: mockAbility.id } });
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.abilities());
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.roleAbilities('admin'));
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.roleAbilities('content_editor'));
    });

    it('should invalidate only the abilities cache key when ability has no roles', async () => {
      const abilityWithNoRoles = {
        ...mockAbility,
        roleAbilities: [],
      };
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(abilityWithNoRoles);
      (prisma.client.ability.delete as jest.Mock).mockResolvedValue(mockAbility);
      cache.del.mockResolvedValue(undefined);

      await service.remove(mockAbility.id);

      expect(cache.del).toHaveBeenCalledTimes(1);
      expect(cache.del).toHaveBeenCalledWith(CACHE_KEYS.abilities());
    });

    it('should not call delete when ability does not exist', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.remove('non-existent-id')).rejects.toThrow(NotFoundException);
      expect(prisma.client.ability.delete).not.toHaveBeenCalled();
    });
  });

  describe('findOneOrFail()', () => {
    it('should return ability when found', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(mockAbility);

      const result = await service.findOneOrFail(mockAbility.id);

      expect(result).toEqual(mockAbilityResponse);
    });

    it('should throw NotFoundException when ability not found', async () => {
      (prisma.client.ability.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.findOneOrFail('non-existent')).rejects.toThrow(NotFoundException);
    });
  });
});
