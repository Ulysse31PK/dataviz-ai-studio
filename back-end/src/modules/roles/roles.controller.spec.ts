import { Test, TestingModule } from '@nestjs/testing';
import { AssignAbilitiesDto, CreateRoleDto, UpdateRoleDto } from './dto/roles.dto';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';

const mockRolesService = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  assignAbilities: jest.fn(),
};

const mockRole = {
  id: 'role-uuid-123',
  name: 'content_editor',
  label: 'Content Editor',
  description: null,
  isSystem: false,
  abilities: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('RolesController', () => {
  let controller: RolesController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RolesController],
      providers: [{ provide: RolesService, useValue: mockRolesService }],
    }).compile();

    controller = module.get<RolesController>(RolesController);
  });

  describe('findAll()', () => {
    it('should delegate to rolesService.findAll and return result', async () => {
      const expected = [mockRole];
      mockRolesService.findAll.mockResolvedValue(expected);

      const result = await controller.findAll();

      expect(mockRolesService.findAll).toHaveBeenCalled();
      expect(result).toEqual(expected);
    });
  });

  describe('findOne()', () => {
    it('should delegate to rolesService.findOne with id and return result', async () => {
      mockRolesService.findOne.mockResolvedValue(mockRole);

      const result = await controller.findOne(mockRole.id);

      expect(mockRolesService.findOne).toHaveBeenCalledWith(mockRole.id);
      expect(result).toEqual(mockRole);
    });
  });

  describe('create()', () => {
    it('should delegate to rolesService.create with dto and return result', async () => {
      const dto: CreateRoleDto = {
        name: 'content_editor',
        label: 'Content Editor',
        description: null,
      };
      mockRolesService.create.mockResolvedValue(mockRole);

      const result = await controller.create(dto);

      expect(mockRolesService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(mockRole);
    });
  });

  describe('update()', () => {
    it('should delegate to rolesService.update with id and dto and return result', async () => {
      const dto: UpdateRoleDto = { label: 'Updated Label' };
      const updated = { ...mockRole, label: 'Updated Label' };
      mockRolesService.update.mockResolvedValue(updated);

      const result = await controller.update(mockRole.id, dto);

      expect(mockRolesService.update).toHaveBeenCalledWith(mockRole.id, dto);
      expect(result).toEqual(updated);
    });
  });

  describe('remove()', () => {
    it('should delegate to rolesService.remove with id', async () => {
      mockRolesService.remove.mockResolvedValue(undefined);

      await controller.remove(mockRole.id);

      expect(mockRolesService.remove).toHaveBeenCalledWith(mockRole.id);
    });
  });

  describe('assignAbilities()', () => {
    it('should delegate to rolesService.assignAbilities with id and dto and return result', async () => {
      const dto: AssignAbilitiesDto = { abilityIds: ['ability-uuid-1', 'ability-uuid-2'] };
      const updated = {
        ...mockRole,
        abilities: [
          {
            id: 'ability-uuid-1',
            name: 'read:user',
            action: 'read',
            subject: 'User',
            description: null,
          },
        ],
      };
      mockRolesService.assignAbilities.mockResolvedValue(updated);

      const result = await controller.assignAbilities(mockRole.id, dto);

      expect(mockRolesService.assignAbilities).toHaveBeenCalledWith(mockRole.id, dto);
      expect(result).toEqual(updated);
    });
  });
});
