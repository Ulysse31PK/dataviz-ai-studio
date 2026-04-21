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

import { JwtPayload } from '@common/decorators';
import { Test, TestingModule } from '@nestjs/testing';
import { Request } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  TwoFactorAuthenticateDto,
  TwoFactorEnableDto,
} from './dto/auth.dto';
import { TwoFactorService } from './two-factor.service';

const mockAuthService = {
  register: jest.fn(),
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
  getMe: jest.fn(),
  loginWith2FA: jest.fn(),
};

const mockTwoFactorService = {
  setup: jest.fn(),
  enable: jest.fn(),
  disable: jest.fn(),
};

const mockUser: JwtPayload = {
  sub: 'user-uuid-123',
  email: 'user@example.com',
  roles: ['user'],
  tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: TwoFactorService, useValue: mockTwoFactorService },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  describe('register()', () => {
    it('should call authService.register with dto and return result', async () => {
      const dto: RegisterDto = { email: 'test@example.com', password: 'Password1!', name: 'Test', tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
      const expected = { message: 'Registration successful' };
      mockAuthService.register.mockResolvedValue(expected);

      const result = await controller.register(dto);

      expect(mockAuthService.register).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expected);
    });
  });

  describe('login()', () => {
    it('should call authService.login with dto and return result', async () => {
      const dto: LoginDto = { email: 'test@example.com', password: 'Password1!' };
      const expected = { accessToken: 'access', refreshToken: 'refresh' };
      mockAuthService.login.mockResolvedValue(expected);

      const result = await controller.login(dto);

      expect(mockAuthService.login).toHaveBeenCalledWith(dto);
      expect(result).toEqual(expected);
    });
  });

  describe('refresh()', () => {
    it('should call authService.refresh with refreshToken and return result', async () => {
      const dto: RefreshTokenDto = { refreshToken: 'refresh-token-value' };
      const expected = { accessToken: 'new-access' };
      mockAuthService.refresh.mockResolvedValue(expected);

      const result = await controller.refresh(dto);

      expect(mockAuthService.refresh).toHaveBeenCalledWith(dto.refreshToken);
      expect(result).toEqual(expected);
    });
  });

  describe('logout()', () => {
    it('should extract Bearer token and call authService.logout', async () => {
      const mockReq = {
        headers: { authorization: 'Bearer my-access-token' },
      } as Request;

      mockAuthService.logout.mockResolvedValue(undefined);

      const result = await controller.logout(mockUser, mockReq);

      expect(mockAuthService.logout).toHaveBeenCalledWith(mockUser.sub, 'my-access-token');
      expect(result).toEqual({ message: 'Logged out successfully' });
    });

    it('should pass undefined token when no Authorization header', async () => {
      const mockReq = {
        headers: {},
      } as Request;

      mockAuthService.logout.mockResolvedValue(undefined);

      await controller.logout(mockUser, mockReq);

      expect(mockAuthService.logout).toHaveBeenCalledWith(mockUser.sub, undefined);
    });

    it('should pass undefined token when authorization is not Bearer', async () => {
      const mockReq = {
        headers: { authorization: 'Basic some-token' },
      } as Request;

      mockAuthService.logout.mockResolvedValue(undefined);

      await controller.logout(mockUser, mockReq);

      expect(mockAuthService.logout).toHaveBeenCalledWith(mockUser.sub, undefined);
    });
  });

  describe('me()', () => {
    it('should call authService.getMe with user sub and return result', async () => {
      const expected = { id: 'user-uuid-123', email: 'user@example.com', name: 'Test' };
      mockAuthService.getMe.mockResolvedValue(expected);

      const result = await controller.me(mockUser);

      expect(mockAuthService.getMe).toHaveBeenCalledWith(mockUser.sub);
      expect(result).toEqual(expected);
    });
  });

  describe('twoFactorAuthenticate()', () => {
    it('should call authService.loginWith2FA with token and code', async () => {
      const dto: TwoFactorAuthenticateDto = { twoFactorToken: 'temp-token', code: '123456' };
      const expected = { accessToken: 'access', refreshToken: 'refresh' };
      mockAuthService.loginWith2FA.mockResolvedValue(expected);

      const result = await controller.twoFactorAuthenticate(dto);

      expect(mockAuthService.loginWith2FA).toHaveBeenCalledWith(dto.twoFactorToken, dto.code);
      expect(result).toEqual(expected);
    });
  });

  describe('twoFactorSetup()', () => {
    it('should call twoFactorService.setup with user sub and return result', async () => {
      const expected = { secret: 'secret', qrCode: 'qr', backupCodes: [] };
      mockTwoFactorService.setup.mockResolvedValue(expected);

      const result = await controller.twoFactorSetup(mockUser);

      expect(mockTwoFactorService.setup).toHaveBeenCalledWith(mockUser.sub);
      expect(result).toEqual(expected);
    });
  });

  describe('twoFactorEnable()', () => {
    it('should call twoFactorService.enable with user sub and totp code', async () => {
      const dto: TwoFactorEnableDto = { totpCode: '123456' };
      mockTwoFactorService.enable.mockResolvedValue(undefined);

      const result = await controller.twoFactorEnable(mockUser, dto);

      expect(mockTwoFactorService.enable).toHaveBeenCalledWith(mockUser.sub, dto.totpCode);
      expect(result).toEqual({ message: '2FA enabled successfully' });
    });
  });

  describe('twoFactorDisable()', () => {
    it('should call twoFactorService.disable with user sub and totp code', async () => {
      const dto: TwoFactorEnableDto = { totpCode: '654321' };
      mockTwoFactorService.disable.mockResolvedValue(undefined);

      await controller.twoFactorDisable(mockUser, dto);

      expect(mockTwoFactorService.disable).toHaveBeenCalledWith(mockUser.sub, dto.totpCode);
    });
  });
});
