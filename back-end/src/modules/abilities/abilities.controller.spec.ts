import { Test, TestingModule } from '@nestjs/testing';
import { AbilitiesController } from './abilities.controller';
import { AbilitiesService } from './abilities.service';
import { CreateAbilityDto } from './dto/abilities.dto';

const mockAbilitiesService = {
  findAll: jest.fn(),
  create: jest.fn(),
  remove: jest.fn(),
};

const mockAbility = {
  id: 'ability-uuid-123',
  name: 'read:user',
  action: 'read',
  subject: 'User',
  fields: [],
  conditions: null,
  description: 'Read user data',
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('AbilitiesController', () => {
  let controller: AbilitiesController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AbilitiesController],
      providers: [{ provide: AbilitiesService, useValue: mockAbilitiesService }],
    }).compile();

    controller = module.get<AbilitiesController>(AbilitiesController);
  });

  describe('findAll()', () => {
    it('should delegate to abilitiesService.findAll and return result', async () => {
      const expected = [mockAbility];
      mockAbilitiesService.findAll.mockResolvedValue(expected);

      const result = await controller.findAll();

      expect(mockAbilitiesService.findAll).toHaveBeenCalled();
      expect(result).toEqual(expected);
    });

    it('should return empty array when no abilities exist', async () => {
      mockAbilitiesService.findAll.mockResolvedValue([]);

      const result = await controller.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('create()', () => {
    it('should delegate to abilitiesService.create with dto and return result', async () => {
      const dto: CreateAbilityDto = {
        name: 'read:user',
        action: 'read',
        subject: 'User',
        fields: [],
        conditions: null,
        description: 'Read user data',
      };
      mockAbilitiesService.create.mockResolvedValue(mockAbility);

      const result = await controller.create(dto);

      expect(mockAbilitiesService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockAbility);
    });
  });

  describe('remove()', () => {
    it('should delegate to abilitiesService.remove with id', async () => {
      mockAbilitiesService.remove.mockResolvedValue(undefined);

      await controller.remove(mockAbility.id);

      expect(mockAbilitiesService.remove).toHaveBeenCalledWith(mockAbility.id);
    });
  });
});
