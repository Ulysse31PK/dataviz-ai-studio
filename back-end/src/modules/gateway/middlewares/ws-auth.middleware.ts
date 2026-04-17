import { JwtPayload } from '@common/decorators';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthenticatedSocket } from '../types/socket.types';

const logger = new Logger('WsAuthMiddleware');

export function createWsAuthMiddleware(jwtService: JwtService, accessSecret: string) {
  return (socket: AuthenticatedSocket, next: (err?: Error) => void) => {
    const token = socket.handshake.auth?.token as string | undefined;

    // Pas de token → connexion anonyme acceptée (accès aux ressources publiques uniquement)
    if (!token) {
      logger.log(`WebSocket connected anonymously (${socket.id})`);
      return next();
    }

    // Token fourni mais invalide → rejet explicite
    try {
      const payload = jwtService.verify<JwtPayload>(token, { secret: accessSecret });
      if (payload.type === '2fa_pending') {
        logger.warn(`WebSocket handshake rejected: 2FA pending token (${socket.id})`);
        return next(new Error('Unauthorized'));
      }
      socket.data.user = payload;
      next();
    } catch {
      logger.warn(`WebSocket handshake rejected: invalid or expired token (${socket.id})`);
      next(new Error('Unauthorized'));
    }
  };
}
