import { JwtPayload } from '@common/decorators';
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedSocket } from '../types/socket.types';

export const WsCurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const client = ctx.switchToWs().getClient<AuthenticatedSocket>();
    const user = client.data?.user;
    return data ? user?.[data] : user;
  },
);
