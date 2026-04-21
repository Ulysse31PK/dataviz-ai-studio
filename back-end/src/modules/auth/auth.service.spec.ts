import { CacheService } from '@cache/cache.service';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { UnauthorizedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { AuthService } from './auth.service';
import { TwoFactorService } from './two-factor.service';

jest.mock('bcrypt');
jest.mock('otplib', () => ({
  TOTP: jest.fn().mockImplementation(() => ({
    verify: jest.fn().mockResolvedValue({ valid: true }),
  })),
  NobleCryptoPlugin: jest.fn(),
  ScureBase32Plugin: jest.fn(),
  generateSecret: jest.fn().mockResolvedValue('TESTSECRET'),
  generateURI: jest.fn().mockResolvedValue('otpauth://totp/test'),
}));
jest.mock('qrcode', () => ({
  toDataURL: jest.fn().mockResolvedValue('data:image/png;base64,fake'),
}));

describe('AuthService', () => {
  let service: AuthService;
  let prisma: DeepMockProxy<PrismaService>;
  let jwtService: DeepMockProxy<JwtService>;
  let eventEmitter: DeepMockProxy<EventEmitter2>;
  let cacheService: DeepMockProxy<CacheService>;
  let twoFactorService: DeepMockProxy<TwoFactorService>;

  const mockConfig = {
    jwt: {
      accessSecret:
        'test-access-secret-min-64-chars-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
      accessExpiration: '15m',
      refreshSecret:
        'test-refresh-secret-min-64-chars-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
      refreshExpiration: '7d',
    },
    security: {
      loginMaxAttempts: 5,
      loginLockoutDuration: 900,
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: JwtService, useValue: mockDeep<JwtService>() },
        { provide: AppConfigService, useValue: mockConfig },
        { provide: EventEmitter2, useValue: mockDeep<EventEmitter2>() },
        { provide: CacheService, useValue: mockDeep<CacheService>() },
        { provide: TwoFactorService, useValue: mockDeep<TwoFactorService>() },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    prisma = module.get(PrismaService) as DeepMockProxy<PrismaService>;
    jwtService = module.get(JwtService) as DeepMockProxy<JwtService>;
    eventEmitter = module.get(EventEmitter2) as DeepMockProxy<EventEmitter2>;
    cacheService = module.get(CacheService) as DeepMockProxy<CacheService>;
    twoFactorService = module.get(TwoFactorService) as DeepMockProxy<TwoFactorService>;
  });

  describe('register', () => {
    const registerDto = {
      email: 'test@example.com',
      password: 'password123',
      name: 'Test User',
      tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    };

    it('should register a new user and return success message', async () => {
      const mockUser = {
        id: 'user-id',
        email: registerDto.email,
        name: registerDto.name,
        password: 'hashed',
        avatar: null,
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
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(mockUser),
      };

      (prisma.client as unknown as Record<string, unknown>).role = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');

      const result = await service.register(registerDto);

      expect(result).toEqual({ message: expect.any(String) });
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'user.registered',
        expect.objectContaining({ email: registerDto.email }),
      );
    });

    it('should return silenced success and emit event if email already exists', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'existing-id', email: registerDto.email, name: 'Existing' }),
      };

      const result = await service.register(registerDto);
      expect(result).toEqual({ message: expect.any(String) });
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'user.re-registration-attempted',
        expect.objectContaining({ email: registerDto.email }),
      );
    });
  });

  describe('login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'password123',
    };

    it('should return tokens on valid credentials', async () => {
      const mockUser = {
        id: 'user-id',
        email: loginDto.email,
        password: 'hashed-password',
        refreshTokenHash: null,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        loginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorBackupCodes: [],
      };

      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(mockUser),
        update: jest.fn().mockResolvedValue(mockUser),
      };

      (prisma.client as unknown as Record<string, unknown>).userRole = {
        findMany: jest.fn().mockResolvedValue([]),
      };

      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-refresh');
      jwtService.signAsync
        .mockResolvedValueOnce('access-token')
        .mockResolvedValueOnce('refresh-token');

      const result = await service.login(loginDto);

      expect(result).toEqual({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      });
    });

    it('should throw UnauthorizedException on invalid email', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(null),
      };

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException on invalid password', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue({
          id: 'user-id',
          email: loginDto.email,
          password: 'hashed-password',
          loginAttempts: 0,
          lockedUntil: null,
          twoFactorEnabled: false,
        }),
        update: jest.fn().mockResolvedValue({}),
      };

      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should clear refresh token hash', async () => {
      const mockUpdate = jest.fn().mockResolvedValue({});
      (prisma.client as unknown as Record<string, unknown>).user = {
        update: mockUpdate,
      };

      cacheService.set.mockResolvedValue(undefined);

      await service.logout('user-id');

      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'user-id' },
        data: { refreshTokenHash: null },
      });
    });
  });
});
