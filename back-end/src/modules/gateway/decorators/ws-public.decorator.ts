import { SetMetadata } from '@nestjs/common';

export const IS_WS_PUBLIC_KEY = 'isWsPublic';

/**
 * Marque un handler WebSocket comme public.
 * Les clients anonymes (sans JWT) peuvent y accéder.
 * Pour les resources nécessitant une auth, utiliser @UseGuards(WsJwtGuard).
 */
export const WsPublic = () => SetMetadata(IS_WS_PUBLIC_KEY, true);
