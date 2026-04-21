import { JwtPayload } from '@common/decorators';
import { PaginationQueryDto } from '@common/dto/pagination.dto';
import { RolesService } from '@modules/roles/roles.service';
import { Test, TestingModule } from '@nestjs/testing';
import { AssignUserRolesDto, CreateUserDto, UpdateUserDto } from './dto/users.dto';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

const mockUsersService = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  exportMyData: jest.fn(),
  deleteMyAccount: jest.fn(),
};

const mockRolesService = {
  getUserRoles: jest.fn(),
  assignRolesToUser: jest.fn(),
};

const mockCaller: JwtPayload = {
  sub: 'caller-uuid-123',
  email: 'caller@example.com',
  roles: ['admin'],
  tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

describe('UsersController', () => {
  let controller: UsersController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: mockUsersService },
        { provide: RolesService, useValue: mockRolesService },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  describe('findAll()', () => {
    it('should delegate to usersService.findAll with query', async () => {
      const query: PaginationQueryDto = { page: 1, limit: 10, sortOrder: 'desc' };
      const expected = { data: [], meta: { total: 0 } };
      mockUsersService.findAll.mockResolvedValue(expected);

      const result = await controller.findAll(query);

      expect(mockUsersService.findAll).toHaveBeenCalledWith(query);
      expect(result).toEqual(expected);
    });
  });

  describe('findOne()', () => {
    it('should delegate to usersService.findOne with id and caller', async () => {
      const id = 'user-uuid-456';
      const expected = { id, email: 'user@example.com', name: 'Test User' };
      mockUsersService.findOne.mockResolvedValue(expected);

      const result = await controller.findOne(id, mockCaller);

      expect(mockUsersService.findOne).toHaveBeenCalledWith(id, mockCaller);
      expect(result).toEqual(expected);
    });
  });

  describe('create()', () => {
    it('should delegate to usersService.create with dto', async () => {
      const dto: CreateUserDto = {
        email: 'new@example.com',
        password: 'Password1!',
        name: 'New User',
        roleIds: [],
        tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      };
      const expected = { id: 'new-uuid', ...dto };
      mockUsersService.create.mockResolvedValue(expected);

      const result = await controller.create(dto);

      expect(mockUsersService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expected);
    });
  });

  describe('update()', () => {
    it('should delegate to usersService.update with id, dto and caller', async () => {
      const id = 'user-uuid-456';
      const dto: UpdateUserDto = { name: 'Updated Name' };
      const expected = { id, name: 'Updated Name' };
      mockUsersService.update.mockResolvedValue(expected);

      const result = await controller.update(id, dto, mockCaller);

      expect(mockUsersService.update).toHaveBeenCalledWith(id, dto, mockCaller);
      expect(result).toEqual(expected);
    });
  });

  describe('remove()', () => {
    it('should delegate to usersService.remove with id', async () => {
      const id = 'user-uuid-456';
      mockUsersService.remove.mockResolvedValue(undefined);

      await controller.remove(id);

      expect(mockUsersService.remove).toHaveBeenCalledWith(id);
    });
  });

  describe('exportMyData()', () => {
    it('should delegate to usersService.exportMyData with caller sub', async () => {
      const expected = { email: 'caller@example.com', data: {} };
      mockUsersService.exportMyData.mockResolvedValue(expected);

      const result = await controller.exportMyData(mockCaller);

      expect(mockUsersService.exportMyData).toHaveBeenCalledWith(mockCaller.sub);
      expect(result).toEqual(expected);
    });
  });

  describe('deleteMyAccount()', () => {
    it('should delegate to usersService.deleteMyAccount with caller sub', async () => {
      mockUsersService.deleteMyAccount.mockResolvedValue(undefined);

      await controller.deleteMyAccount(mockCaller);

      expect(mockUsersService.deleteMyAccount).toHaveBeenCalledWith(mockCaller.sub);
    });
  });

  describe('getUserRoles()', () => {
    it('should delegate to rolesService.getUserRoles with id', async () => {
      const id = 'user-uuid-456';
      const expected = [{ id: 'role-id', name: 'admin', label: 'Admin' }];
      mockRolesService.getUserRoles.mockResolvedValue(expected);

      const result = await controller.getUserRoles(id);

      expect(mockRolesService.getUserRoles).toHaveBeenCalledWith(id);
      expect(result).toEqual(expected);
    });
  });

  describe('assignRoles()', () => {
    it('should call assignRolesToUser then getUserRoles and return updated roles', async () => {
      const id = 'user-uuid-456';
      const dto: AssignUserRolesDto = { roleIds: ['role-uuid-1', 'role-uuid-2'] };
      const updatedRoles = [
        { id: 'role-uuid-1', name: 'admin', label: 'Admin' },
        { id: 'role-uuid-2', name: 'editor', label: 'Editor' },
      ];
      mockRolesService.assignRolesToUser.mockResolvedValue(undefined);
      mockRolesService.getUserRoles.mockResolvedValue(updatedRoles);

      const result = await controller.assignRoles(id, dto, mockCaller);

      expect(mockRolesService.assignRolesToUser).toHaveBeenCalledWith(id, dto.roleIds, mockCaller.roles);
      expect(mockRolesService.getUserRoles).toHaveBeenCalledWith(id);
      expect(result).toEqual(updatedRoles);
    });
  });
});
