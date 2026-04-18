import { IS_PUBLIC_KEY } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { SubscriptionGuard } from './subscription.guard';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeContext(user: Record<string, unknown> | undefined, isPublic = false): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
    // Reflector is injected separately — not on the context
  } as unknown as ExecutionContext;
}

describe('SubscriptionGuard', () => {
  let guard: SubscriptionGuard;
  let prisma: DeepMockProxy<PrismaService>;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();
    reflector = { getAllAndOverride: jest.fn() } as unknown as jest.Mocked<Reflector>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionGuard,
        { provide: PrismaService, useValue: prisma },
        { provide: Reflector, useValue: reflector },
      ],
    }).compile();

    guard = module.get(SubscriptionGuard);
  });

  const activeUser = {
    sub: 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'user@test.ci',
    roles: ['user'],
    tenantId: TENANT_ID,
    jti: 'jti-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  };

  const superAdmin = { ...activeUser, roles: ['super_admin'] };

  // ────────────────────────────────────────────────────────────────────────
  it('returns true for @Public() routes without DB call', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(true); // isPublic = true
    const ctx = makeContext(activeUser, true);

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(prisma.client.subscription.findUnique).not.toHaveBeenCalled();
  });

  it('returns true for unauthenticated requests (no user)', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    const ctx = makeContext(undefined);

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(prisma.client.subscription.findUnique).not.toHaveBeenCalled();
  });

  it('returns true for super_admin regardless of subscription status', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    const ctx = makeContext(superAdmin);

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(prisma.client.subscription.findUnique).not.toHaveBeenCalled();
  });

  it('returns true for user with no tenantId (legacy user)', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    const legacyUser = { ...activeUser, tenantId: undefined };
    const ctx = makeContext(legacyUser);

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
  });

  it('returns true for ACTIVE subscription', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    prisma.client.subscription.findUnique.mockResolvedValueOnce({
      status: 'ACTIVE',
    } as never);
    const ctx = makeContext(activeUser);

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
  });

  it('returns true for TRIAL subscription', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    prisma.client.subscription.findUnique.mockResolvedValueOnce({
      status: 'TRIAL',
    } as never);
    const ctx = makeContext(activeUser);

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
  });

  it('throws 402 for SUSPENDED subscription', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    prisma.client.subscription.findUnique.mockResolvedValueOnce({
      status: 'SUSPENDED',
    } as never);
    const ctx = makeContext(activeUser);

    await expect(guard.canActivate(ctx)).rejects.toThrow(HttpException);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({
      status: HttpStatus.PAYMENT_REQUIRED,
    });
  });

  it('throws 402 for PAST_DUE subscription', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    prisma.client.subscription.findUnique.mockResolvedValueOnce({
      status: 'PAST_DUE',
    } as never);
    const ctx = makeContext(activeUser);

    await expect(guard.canActivate(ctx)).rejects.toThrow(HttpException);
  });

  it('throws 402 when subscription does not exist', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    prisma.client.subscription.findUnique.mockResolvedValueOnce(null);
    const ctx = makeContext(activeUser);

    await expect(guard.canActivate(ctx)).rejects.toThrow(HttpException);
  });

  it('includes SUBSCRIPTION_INACTIVE error code in the 402 body', async () => {
    reflector.getAllAndOverride.mockReturnValueOnce(false);
    prisma.client.subscription.findUnique.mockResolvedValueOnce({
      status: 'SUSPENDED',
    } as never);
    const ctx = makeContext(activeUser);

    try {
      await guard.canActivate(ctx);
      fail('Expected exception not thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const response = (err as HttpException).getResponse() as Record<string, unknown>;
      const error = response.error as Record<string, unknown>;
      expect(error.code).toBe('SUBSCRIPTION_INACTIVE');
    }
  });
});
