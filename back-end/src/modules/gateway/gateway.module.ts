import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AppGateway } from './app.gateway';
import { GatewayEventsListener } from './gateway-events.listener';
import { GatewayService } from './gateway.service';
import { WsJwtGuard } from './guards/ws-jwt.guard';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [AppGateway, GatewayService, WsJwtGuard, GatewayEventsListener],
  exports: [GatewayService, WsJwtGuard],
})
export class GatewayModule {}
