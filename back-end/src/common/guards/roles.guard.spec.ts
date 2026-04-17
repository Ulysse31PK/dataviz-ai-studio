import { ROLES_KEY } from '@common/decorators';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { RolesGuard } from './roles.guard';

const createMockExecutionContext = (user: { roles: string[] }): ExecutionContext =>
  ({
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue({ user }),
    }),
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(async () => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [RolesGuard, { provide: Reflector, useValue: reflector }],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
  });

  describe('canActivate()', () => {
    it('should return true when no roles are required', () => {
      const context = createMockExecutionContext({ roles: [] });
      reflector.getAllAndOverride.mockReturnValue(undefined);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should return true when required roles array is null/falsy', () => {
      const context = createMockExecutionContext({ roles: ['user'] });
      reflector.getAllAndOverride.mockReturnValue(null as unknown as string[]);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should return true when user has the required role', () => {
      const context = createMockExecutionContext({ roles: ['admin', 'user'] });
      reflector.getAllAndOverride.mockReturnValue(['admin']);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
    });

    it('should return true when user has one of multiple required roles', () => {
      const context = createMockExecutionContext({ roles: ['super_admin'] });
      reflector.getAllAndOverride.mockReturnValue(['admin', 'super_admin']);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should return false when user does not have any required role', () => {
      const context = createMockExecutionContext({ roles: ['user'] });
      reflector.getAllAndOverride.mockReturnValue(['admin', 'super_admin']);

      const result = guard.canActivate(context);

      expect(result).toBe(false);
    });

    it('should return false when user has empty roles and a role is required', () => {
      const context = createMockExecutionContext({ roles: [] });
      reflector.getAllAndOverride.mockReturnValue(['admin']);

      const result = guard.canActivate(context);

      expect(result).toBe(false);
    });
  });
});
