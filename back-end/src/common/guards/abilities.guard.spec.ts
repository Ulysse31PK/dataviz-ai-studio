import { CHECK_ABILITIES_KEY, JwtPayload } from '@common/decorators';
import { CaslAbilityFactory } from '@modules/auth/casl/casl-ability.factory';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { AbilitiesGuard } from './abilities.guard';

const createMockExecutionContext = (user: JwtPayload): ExecutionContext =>
  ({
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue({ user }),
    }),
  }) as unknown as ExecutionContext;

const mockUser: JwtPayload = {
  sub: 'user-uuid',
  email: 'user@example.com',
  roles: ['content_editor'],
  tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

describe('AbilitiesGuard', () => {
  let guard: AbilitiesGuard;
  let reflector: jest.Mocked<Reflector>;
  let caslAbilityFactory: jest.Mocked<CaslAbilityFactory>;

  beforeEach(async () => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;

    caslAbilityFactory = {
      createForUser: jest.fn(),
    } as unknown as jest.Mocked<CaslAbilityFactory>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AbilitiesGuard,
        { provide: Reflector, useValue: reflector },
        { provide: CaslAbilityFactory, useValue: caslAbilityFactory },
      ],
    }).compile();

    guard = module.get<AbilitiesGuard>(AbilitiesGuard);
  });

  describe('canActivate()', () => {
    it('should return true when no requirements are defined', async () => {
      const context = createMockExecutionContext(mockUser);
      reflector.getAllAndOverride.mockReturnValue(undefined);

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(caslAbilityFactory.createForUser).not.toHaveBeenCalled();
    });

    it('should return true when requirements array is empty', async () => {
      const context = createMockExecutionContext(mockUser);
      reflector.getAllAndOverride.mockReturnValue([]);

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(caslAbilityFactory.createForUser).not.toHaveBeenCalled();
    });

    it('should return true when all requirements are satisfied', async () => {
      const context = createMockExecutionContext(mockUser);
      reflector.getAllAndOverride.mockReturnValue([
        { action: 'read', subject: 'User' },
        { action: 'update', subject: 'User' },
      ]);

      const mockAbility = { can: jest.fn().mockReturnValue(true) };
      caslAbilityFactory.createForUser.mockResolvedValue(mockAbility as never);

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(caslAbilityFactory.createForUser).toHaveBeenCalledWith(mockUser);
      expect(mockAbility.can).toHaveBeenCalledTimes(2);
      expect(reflector.getAllAndOverride).toHaveBeenCalledWith(CHECK_ABILITIES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
    });

    it('should return false when at least one requirement is not satisfied', async () => {
      const context = createMockExecutionContext(mockUser);
      reflector.getAllAndOverride.mockReturnValue([
        { action: 'read', subject: 'User' },
        { action: 'delete', subject: 'User' },
      ]);

      const mockAbility = {
        can: jest
          .fn()
          .mockReturnValueOnce(true) // read:User → allowed
          .mockReturnValueOnce(false), // delete:User → denied
      };
      caslAbilityFactory.createForUser.mockResolvedValue(mockAbility as never);

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(caslAbilityFactory.createForUser).toHaveBeenCalledWith(mockUser);
    });

    it('should return false when all requirements are denied', async () => {
      const context = createMockExecutionContext(mockUser);
      reflector.getAllAndOverride.mockReturnValue([{ action: 'create', subject: 'Role' }]);

      const mockAbility = { can: jest.fn().mockReturnValue(false) };
      caslAbilityFactory.createForUser.mockResolvedValue(mockAbility as never);

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
    });
  });
});
