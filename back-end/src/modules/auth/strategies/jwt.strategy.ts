import { CacheService } from '@cache/cache.service';
import { JwtPayload } from '@common/decorators';
import { requestStore } from '@common/middleware/correlation-id.middleware';
import { AppConfigService } from '@config/config.service';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: AppConfigService,
    private readonly cache: CacheService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.jwt.accessSecret,
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    // Reject 2FA pending tokens — they cannot be used as access tokens
    if (payload.type === '2fa_pending') {
      throw new UnauthorizedException('2FA verification required');
    }

    // Reject tokens that were explicitly revoked on logout
    if (payload.jti) {
      const isRevoked = await this.cache.get<boolean>(`jti:revoked:${payload.jti}`);
      if (isRevoked) {
        throw new UnauthorizedException('Token has been revoked');
      }
    }

    const store = requestStore.getStore();
    if (store) {
      store.userId = payload.sub;
    }
    return payload;
  }
}
