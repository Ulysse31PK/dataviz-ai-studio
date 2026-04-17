import { CacheService } from '@cache/cache.service';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { TwoFactorService } from './two-factor.service';

jest.mock('bcrypt');
jest.mock('qrcode', () => ({
  toDataURL: jest.fn().mockResolvedValue('data:image/png;base64,fake'),
}));
jest.mock('otplib', () => ({
  TOTP: jest.fn().mockImplementation(() => ({
    verify: jest.fn().mockResolvedValue({ valid: true }),
  })),
  NobleCryptoPlugin: jest.fn(),
  ScureBase32Plugin: jest.fn(),
  generateSecret: jest.fn().mockResolvedValue('TESTSECRET'),
  generateURI: jest.fn().mockResolvedValue('otpauth://totp/test'),
}));

describe('TwoFactorService', () => {
  let service: TwoFactorService;
  let prisma: DeepMockProxy<PrismaService>;
  let jwtService: DeepMockProxy<JwtService>;

  const mockConfig = {
    jwt: {
      accessSecret:
        'test-secret-min-64-chars-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    },
    appName: 'TestApp',
  };

  const BASE_USER_2FA = {
    id: 'user-id',
    email: 'user@example.com',
    twoFactorEnabled: false,
    twoFactorSecret: null,
    twoFactorBackupCodes: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TwoFactorService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: JwtService, useValue: mockDeep<JwtService>() },
        { provide: AppConfigService, useValue: mockConfig },
        { provide: CacheService, useValue: mockDeep<CacheService>() },
      ],
    }).compile();

    service = module.get<TwoFactorService>(TwoFactorService);
    prisma = module.get(PrismaService) as DeepMockProxy<PrismaService>;
    jwtService = module.get(JwtService) as DeepMockProxy<JwtService>;
  });

  describe('setup', () => {
    it('should generate secret, QR code, and backup codes', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER_2FA),
        update: jest.fn().mockResolvedValue({}),
      };
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-code');

      const result = await service.setup('user-id');

      expect(result).toHaveProperty('secret');
      expect(result).toHaveProperty('qrCodeDataUrl');
      expect(result.backupCodes).toHaveLength(10);
    });

    it('should throw BadRequestException if 2FA already enabled', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue({ ...BASE_USER_2FA, twoFactorEnabled: true }),
      };

      await expect(service.setup('user-id')).rejects.toThrow(BadRequestException);
    });
  });

  describe('enable', () => {
    it('should enable 2FA after valid TOTP code', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue({ ...BASE_USER_2FA, twoFactorSecret: 'SECRET' }),
        update: jest.fn().mockResolvedValue({}),
      };

      await expect(service.enable('user-id', '123456')).resolves.toBeUndefined();
    });

    it('should throw BadRequestException if setup not initiated', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER_2FA),
      };

      await expect(service.enable('user-id', '123456')).rejects.toThrow(BadRequestException);
    });
  });

  describe('disable', () => {
    it('should disable 2FA with valid code', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue({
          ...BASE_USER_2FA,
          twoFactorEnabled: true,
          twoFactorSecret: 'SECRET',
          twoFactorBackupCodes: [],
        }),
        update: jest.fn().mockResolvedValue({}),
      };
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.disable('user-id', '123456')).resolves.toBeUndefined();
    });

    it('should throw BadRequestException if 2FA not enabled', async () => {
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue(BASE_USER_2FA),
      };

      await expect(service.disable('user-id', '123456')).rejects.toThrow(BadRequestException);
    });
  });

  describe('generatePendingToken', () => {
    it('should return a signed JWT', () => {
      jwtService.sign.mockReturnValue('pending-token');

      const token = service.generatePendingToken('user-id', 'user@example.com');

      expect(token).toBe('pending-token');
      expect(jwtService.sign).toHaveBeenCalledWith(
        expect.objectContaining({ sub: 'user-id', type: '2fa_pending' }),
        expect.any(Object),
      );
    });
  });

  describe('validatePendingToken', () => {
    it('should throw UnauthorizedException for invalid token type', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'user-id',
        email: 'user@example.com',
        roles: [],
        type: 'access', // wrong type
        jti: 'some-jti',
      });

      await expect(service.validatePendingToken('bad-token', '123456')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw UnauthorizedException for invalid 2FA code', async () => {
      jwtService.verify.mockReturnValue({
        sub: 'user-id',
        email: 'user@example.com',
        roles: [],
        type: '2fa_pending',
        jti: 'some-jti',
      });
      (prisma.client as unknown as Record<string, unknown>).user = {
        findUnique: jest.fn().mockResolvedValue({
          twoFactorSecret: 'SECRET',
          twoFactorBackupCodes: [],
        }),
        update: jest.fn().mockResolvedValue({}),
      };
      // Overrider directement l'instance totp du service (créée en beforeEach)
      (service as unknown as { totp: { verify: jest.Mock } }).totp.verify = jest
        .fn()
        .mockResolvedValue({ valid: false });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.validatePendingToken('token', '000000')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
