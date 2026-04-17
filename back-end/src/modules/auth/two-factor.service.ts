import { CacheService } from '@cache/cache.service';
import { BCRYPT_SALT_ROUNDS } from '@common/constants';
import { JwtPayload } from '@common/decorators';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { generateSecret, generateURI, NobleCryptoPlugin, ScureBase32Plugin, TOTP } from 'otplib';
import * as QRCode from 'qrcode';
import { TokenResponse } from './dto/auth.dto';

const TWO_FA_TOKEN_TTL = '5m';
const TWO_FA_TOKEN_TTL_SECONDS = 5 * 60;
const BACKUP_CODE_COUNT = 10;

/** Plugins otplib v13 requis pour TOTP + base32 */
const OTPLIB_PLUGINS = {
  crypto: new NobleCryptoPlugin(),
  base32: new ScureBase32Plugin(),
};

@Injectable()
export class TwoFactorService {
  private readonly totp = new TOTP(OTPLIB_PLUGINS);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly cache: CacheService,
  ) {}

  /**
   * Génère un nouveau secret TOTP et retourne le QR code + les backup codes.
   * Le 2FA N'est PAS encore activé — l'utilisateur doit confirmer avec enable().
   */
  async setup(
    userId: string,
  ): Promise<{ secret: string; qrCodeDataUrl: string; backupCodes: string[] }> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { email: true, twoFactorEnabled: true },
    });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.twoFactorEnabled) throw new BadRequestException('2FA is already enabled');

    const secret = await generateSecret(OTPLIB_PLUGINS);
    const otpAuthUrl = await generateURI({
      label: user.email,
      issuer: this.config.appName,
      secret,
      ...OTPLIB_PLUGINS,
    });
    const qrCodeDataUrl = await QRCode.toDataURL(otpAuthUrl);
    const backupCodes = this.generateBackupCodes();

    const hashedBackupCodes = await Promise.all(
      backupCodes.map((c) => bcrypt.hash(c, BCRYPT_SALT_ROUNDS)),
    );
    await this.prisma.client.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret, twoFactorBackupCodes: hashedBackupCodes },
    });

    return { secret, qrCodeDataUrl, backupCodes };
  }

  /**
   * Active le 2FA après vérification du premier code TOTP.
   */
  async enable(userId: string, totpCode: string): Promise<void> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { twoFactorSecret: true, twoFactorEnabled: true },
    });
    if (!user?.twoFactorSecret)
      throw new BadRequestException('2FA setup not initiated. Call /auth/2fa/setup first');
    if (user.twoFactorEnabled) throw new BadRequestException('2FA is already enabled');

    const isValid = await this.verifyTotp(totpCode, user.twoFactorSecret);
    if (!isValid) throw new BadRequestException('Invalid TOTP code');

    await this.prisma.client.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true },
    });
  }

  /**
   * Désactive le 2FA après vérification du code TOTP ou d'un backup code.
   */
  async disable(userId: string, code: string): Promise<void> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { twoFactorSecret: true, twoFactorEnabled: true, twoFactorBackupCodes: true },
    });
    if (!user?.twoFactorEnabled) throw new BadRequestException('2FA is not enabled');

    const result = await this.checkCode(user.twoFactorSecret!, user.twoFactorBackupCodes, code);
    if (!result.valid) throw new BadRequestException('Invalid code');

    await this.prisma.client.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: false, twoFactorSecret: null, twoFactorBackupCodes: [] },
    });
  }

  /**
   * Émet un token 2FA pending (TTL 5 min).
   * Appelé par AuthService.login() quand le 2FA est activé.
   */
  generatePendingToken(userId: string, email: string): string {
    return this.jwtService.sign(
      { sub: userId, email, roles: [], type: '2fa_pending', jti: randomUUID() },
      { secret: this.config.jwt.twoFaSecret, expiresIn: TWO_FA_TOKEN_TTL },
    );
  }

  /**
   * Valide le token pending + le code TOTP/backup.
   * Retourne userId + email pour que AuthService génère les vrais tokens.
   */
  async validatePendingToken(
    twoFactorToken: string,
    code: string,
  ): Promise<{ userId: string; email: string }> {
    let payload: JwtPayload & { type?: string };
    try {
      payload = this.jwtService.verify(twoFactorToken, {
        secret: this.config.jwt.twoFaSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired 2FA token');
    }

    if (payload.type !== '2fa_pending') {
      throw new UnauthorizedException('Invalid 2FA token type');
    }

    // Rejeter les tokens déjà consommés (protection contre le replay)
    if (payload.jti) {
      const alreadyUsed = await this.cache.get<boolean>(`jti:2fa_used:${payload.jti}`);
      if (alreadyUsed) {
        throw new UnauthorizedException('2FA token already used');
      }
    }

    const user = await this.prisma.client.user.findUnique({
      where: { id: payload.sub },
      select: { twoFactorSecret: true, twoFactorBackupCodes: true },
    });

    if (!user?.twoFactorSecret) {
      throw new UnauthorizedException('2FA not configured for this account');
    }

    const result = await this.checkCode(user.twoFactorSecret, user.twoFactorBackupCodes, code);
    if (!result.valid) throw new UnauthorizedException('Invalid 2FA code');

    // Blacklister le JTI pour empêcher toute réutilisation dans la fenêtre de 5 min
    if (payload.jti) {
      await this.cache.set(`jti:2fa_used:${payload.jti}`, true, TWO_FA_TOKEN_TTL_SECONDS);
    }

    // Consomme le backup code s'il a été utilisé
    if (result.usedBackupIndex !== undefined) {
      const updatedCodes = user.twoFactorBackupCodes.filter((_, i) => i !== result.usedBackupIndex);
      await this.prisma.client.user.update({
        where: { id: payload.sub },
        data: { twoFactorBackupCodes: updatedCodes },
      });
    }

    return { userId: payload.sub, email: payload.email };
  }

  private async verifyTotp(token: string, secret: string): Promise<boolean> {
    const result = await this.totp.verify(token, { secret, ...OTPLIB_PLUGINS });
    return typeof result === 'object' ? result.valid : false;
  }

  private async checkCode(
    secret: string,
    backupCodes: string[],
    code: string,
  ): Promise<{ valid: boolean; usedBackupIndex?: number }> {
    if (/^\d{6}$/.test(code)) {
      const valid = await this.verifyTotp(code, secret);
      if (valid) return { valid: true };
    }

    for (let i = 0; i < backupCodes.length; i++) {
      // biome-ignore lint/nursery/noAwaitInLoop: sequential comparison required for bcrypt
      const matches = await bcrypt.compare(code, backupCodes[i]);
      if (matches) return { valid: true, usedBackupIndex: i };
    }

    return { valid: false };
  }

  private generateBackupCodes(): string[] {
    return Array.from({ length: BACKUP_CODE_COUNT }, () =>
      randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase(),
    );
  }
}
