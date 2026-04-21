import { CacheService } from '@cache/cache.service';
import { BCRYPT_SALT_ROUNDS } from '@common/constants';
import { JwtPayload } from '@common/decorators';
import { isAdmin } from '@common/utils/auth.utils';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import {
  LoginDto,
  LoginResponse,
  MeResponse,
  RegisterDto,
  RegisterResponse,
  TokenResponse,
} from './dto/auth.dto';
import { EmailReRegistrationAttemptedEvent } from './events/email-re-registration-attempted.event';
import { PasswordResetRequestedEvent } from './events/password-reset-requested.event';
import { UserRegisteredEvent } from './events/user-registered.event';
import { TwoFactorService } from './two-factor.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly cache: CacheService,
    private readonly eventEmitter: EventEmitter2,
    private readonly twoFactor: TwoFactorService,
  ) {}

  async register(dto: RegisterDto): Promise<RegisterResponse> {
    const existing = await this.prisma.client.user.findUnique({
      where: { email: dto.email },
    });

    // Réponse non-discriminante : ne jamais révéler si l'email est déjà enregistré
    if (existing) {
      this.eventEmitter.emit(
        'user.re-registration-attempted',
        new EmailReRegistrationAttemptedEvent(existing.email, existing.name),
      );
      return { message: 'Registration received. You can now log in.' };
    }

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    // Récupérer le rôle "user" par défaut
    const defaultRole = await this.prisma.client.role.findUnique({
      where: { name: 'user' },
    });

    const user = await this.prisma.client.user.create({
      data: {
        email: dto.email,
        password: hashedPassword,
        name: dto.name,
        tenantId: dto.tenantId,
        ...(defaultRole && {
          userRoles: { create: { roleId: defaultRole.id } },
        }),
      },
    });

    this.eventEmitter.emit(
      'user.registered',
      new UserRegisteredEvent(user.id, user.email, user.name),
    );

    return { message: 'Registration received. You can now log in.' };
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.prisma.client.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check account lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const remainingSeconds = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000);
      throw new ForbiddenException(
        `Account temporarily locked. Try again in ${remainingSeconds} seconds.`,
      );
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);

    if (!isPasswordValid) {
      const maxAttempts = this.config.security.loginMaxAttempts;
      const newAttempts = user.loginAttempts + 1;

      if (newAttempts >= maxAttempts) {
        const lockoutSeconds = this.config.security.loginLockoutDuration;
        await this.prisma.client.user.update({
          where: { id: user.id },
          data: {
            loginAttempts: newAttempts,
            lockedUntil: new Date(Date.now() + lockoutSeconds * 1000),
          },
        });
        throw new ForbiddenException(
          `Too many failed attempts. Account locked for ${Math.round(lockoutSeconds / 60)} minutes.`,
        );
      }

      await this.prisma.client.user.update({
        where: { id: user.id },
        data: { loginAttempts: newAttempts },
      });

      throw new UnauthorizedException('Invalid credentials');
    }

    // Reset lockout state and record last login on success
    await this.prisma.client.user.update({
      where: { id: user.id },
      data: {
        loginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const roles = await this.getUserRoleNames(user.id);

    // Le 2FA est obligatoire pour les admins — bloquer la session si non configuré
    // En développement, ce check est désactivé pour faciliter les tests
    const isDev = process.env.NODE_ENV === 'development';
    if (!isDev && isAdmin(roles) && !user.twoFactorEnabled) {
      throw new ForbiddenException(
        '2FA is required for admin accounts. Please contact a super admin to set it up.',
      );
    }

    // Si le 2FA est activé, retourner un token temporaire au lieu des vrais tokens
    if (user.twoFactorEnabled) {
      const twoFactorToken = this.twoFactor.generatePendingToken(user.id, user.email);
      return { requiresTwoFactor: true, twoFactorToken };
    }

    const tokens = await this.generateTokens({
      sub: user.id,
      email: user.email,
      roles,
      tenantId: user.tenantId ?? '',
    });
    await this.updateRefreshTokenHash(user.id, tokens.refreshToken);
    return tokens;
  }

  async loginWith2FA(twoFactorToken: string, code: string): Promise<TokenResponse> {
    const { userId, email } = await this.twoFactor.validatePendingToken(twoFactorToken, code);
    const [roles, tenantId] = await Promise.all([
      this.getUserRoleNames(userId),
      this.getUserTenantId(userId),
    ]);
    const tokens = await this.generateTokens({ sub: userId, email, roles, tenantId });
    await this.updateRefreshTokenHash(userId, tokens.refreshToken);
    return tokens;
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.client.user.findUnique({ where: { email } });

    // Réponse non-discriminante : ne jamais révéler si l'email existe
    if (!user) return;

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 heure

    await this.prisma.client.user.update({
      where: { id: user.id },
      data: { resetTokenHash: tokenHash, resetTokenExpiresAt: expiresAt },
    });

    // M-01 : on passe le lien complet (pas le token brut) pour éviter de stocker
    // un champ "resetToken" en clair dans le payload BullMQ/Redis.
    const resetLink = `${this.config.frontendUrl}/reset-password?token=${rawToken}`;
    this.eventEmitter.emit(
      'password.reset-requested',
      new PasswordResetRequestedEvent(user.id, user.email, user.name, resetLink),
    );
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    const user = await this.prisma.client.user.findFirst({
      where: {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { gt: new Date() },
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);

    // H-01 : invalider le refresh token existant pour révoquer toutes les sessions actives.
    // Un attaquant disposant d'un refresh token volé ne peut plus s'authentifier
    // après que la victime a changé son mot de passe.
    await this.prisma.client.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        refreshTokenHash: null,
        loginAttempts: 0,
        lockedUntil: null,
      },
    });
  }

  async refresh(refreshToken: string): Promise<TokenResponse> {
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.config.jwt.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Pre-compute outside the transaction — bcrypt is CPU-intensive
    const roles = await this.getUserRoleNames(payload.sub);
    const tokens = await this.generateTokens({
      sub: payload.sub,
      email: payload.email,
      roles,
      tenantId: payload.tenantId,
    });
    const newHash = await bcrypt.hash(tokens.refreshToken, BCRYPT_SALT_ROUNDS);

    // Atomic: read current hash, verify, and rotate in one transaction
    // Prevents race conditions when concurrent refresh requests arrive simultaneously
    let suspicious = false;
    try {
      await this.prisma.client.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: payload.sub },
          select: { refreshTokenHash: true },
        });

        if (!user?.refreshTokenHash) {
          throw new UnauthorizedException('Invalid refresh token');
        }

        const isTokenValid = await bcrypt.compare(refreshToken, user.refreshTokenHash);

        if (!isTokenValid) {
          // Hash mismatch = token already consumed — invalidate session without throwing
          // so the null update commits before we raise the error
          await tx.user.update({
            where: { id: payload.sub },
            data: { refreshTokenHash: null },
          });
          suspicious = true;
          return;
        }

        await tx.user.update({
          where: { id: payload.sub },
          data: { refreshTokenHash: newHash },
        });
      });
    } catch (error) {
      throw error instanceof UnauthorizedException
        ? error
        : new UnauthorizedException('Invalid refresh token');
    }

    if (suspicious) {
      this.eventEmitter.emit('auth.suspicious_refresh', {
        userId: payload.sub,
        email: payload.email,
      });
      throw new UnauthorizedException('Invalid refresh token');
    }

    return tokens;
  }

  async logout(userId: string, accessToken?: string): Promise<void> {
    // Blacklist the access token until its natural expiry so it cannot be reused after logout
    if (accessToken) {
      try {
        const decoded = this.jwtService.decode(accessToken) as
          | (JwtPayload & { exp?: number })
          | null;
        if (decoded?.jti && decoded?.exp) {
          const ttlSeconds = decoded.exp - Math.floor(Date.now() / 1000);
          if (ttlSeconds > 0) {
            await this.cache.set(`jti:revoked:${decoded.jti}`, true, ttlSeconds);
          }
        }
      } catch {
        // Non-fatal: token already expired or malformed
      }
    }

    await this.prisma.client.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
  }

  async getMe(userId: string): Promise<MeResponse> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatar: true,
        twoFactorEnabled: true,
        userRoles: {
          select: {
            role: {
              select: { name: true },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      roles: user.userRoles.map((ur) => ur.role.name),
      twoFactorEnabled: user.twoFactorEnabled,
    };
  }

  private async getUserRoleNames(userId: string): Promise<string[]> {
    const userRoles = await this.prisma.client.userRole.findMany({
      where: { userId },
      select: { role: { select: { name: true } } },
    });
    return userRoles.map((ur) => ur.role.name);
  }

  private async getUserTenantId(userId: string): Promise<string> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: { tenantId: true },
    });
    return user?.tenantId ?? '';
  }

  private async generateTokens(payload: JwtPayload): Promise<TokenResponse> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        {
          secret: this.config.jwt.accessSecret,
          expiresIn: this.config.jwt.accessExpiration,
        },
      ),
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        {
          secret: this.config.jwt.refreshSecret,
          expiresIn: this.config.jwt.refreshExpiration,
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  private async updateRefreshTokenHash(userId: string, refreshToken: string): Promise<void> {
    const hash = await bcrypt.hash(refreshToken, BCRYPT_SALT_ROUNDS);
    await this.prisma.client.user.update({
      where: { id: userId },
      data: { refreshTokenHash: hash },
    });
  }
}
