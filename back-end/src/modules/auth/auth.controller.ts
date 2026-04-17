import { CurrentUser, JwtPayload, Public } from '@common/decorators';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  TwoFactorAuthenticateDto,
  TwoFactorEnableDto,
} from './dto/auth.dto';
import { TwoFactorService } from './two-factor.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly twoFactorService: TwoFactorService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('register')
  @ApiOperation({ summary: 'Register a new user' })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password' })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout and invalidate refresh token' })
  async logout(@CurrentUser() user: JwtPayload, @Req() req: Request) {
    const authHeader = req.headers.authorization;
    const accessToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    await this.authService.logout(user.sub, accessToken);
    return { message: 'Logged out successfully' };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  async me(@CurrentUser() user: JwtPayload) {
    return this.authService.getMe(user.sub);
  }

  // ─── Password Reset ────────────────────────────────────────────────────────

  @Public()
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a password reset link (non-discriminant response)' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.authService.forgotPassword(dto.email);
    return { message: 'If this email is registered, a reset link has been sent.' };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using the token received by email' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.password);
    return { message: 'Password has been reset successfully.' };
  }

  // ─── 2FA ───────────────────────────────────────────────────────────────────

  /**
   * Finalise le login quand le 2FA est activé.
   * Appelé après POST /auth/login quand requiresTwoFactor=true.
   */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 300000 } })
  @Post('2fa/authenticate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete login with 2FA TOTP code or backup code' })
  async twoFactorAuthenticate(@Body() dto: TwoFactorAuthenticateDto) {
    return this.authService.loginWith2FA(dto.twoFactorToken, dto.code);
  }

  /**
   * Initie la configuration 2FA — retourne le secret, QR code et backup codes.
   * Le 2FA N'est PAS encore activé à ce stade.
   */
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  @Post('2fa/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize 2FA setup (returns secret + QR code + backup codes)' })
  async twoFactorSetup(@CurrentUser() user: JwtPayload) {
    return this.twoFactorService.setup(user.sub);
  }

  /**
   * Active le 2FA après validation du premier code TOTP.
   */
  @Post('2fa/enable')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Enable 2FA after verifying TOTP code' })
  async twoFactorEnable(@CurrentUser() user: JwtPayload, @Body() dto: TwoFactorEnableDto) {
    await this.twoFactorService.enable(user.sub, dto.totpCode);
    return { message: '2FA enabled successfully' };
  }

  /**
   * Désactive le 2FA après validation du code courant.
   */
  @Delete('2fa/disable')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Disable 2FA (requires current TOTP code or backup code)' })
  async twoFactorDisable(
    @CurrentUser() user: JwtPayload,
    @Body() dto: TwoFactorEnableDto,
  ): Promise<void> {
    await this.twoFactorService.disable(user.sub, dto.totpCode);
  }
}
