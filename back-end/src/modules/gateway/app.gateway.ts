import { AppConfigService } from '@config/config.service';
import { Logger, OnModuleDestroy, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import { GatewayService } from './gateway.service';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { createWsAuthMiddleware } from './middlewares/ws-auth.middleware';
import {
  AuthenticatedSocket,
  joinRoomSchema,
  leaveRoomSchema,
  WsEvents,
} from './types/socket.types';

@WebSocketGateway({ cors: false, namespace: '/' })
export class AppGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  private readonly logger = new Logger(AppGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly gatewayService: GatewayService,
  ) {}

  afterInit(server: Server) {
    const middleware = createWsAuthMiddleware(this.jwtService, this.config.jwt.accessSecret);
    server.use(middleware);
    this.gatewayService.setServer(server);
    this.logger.log('WebSocket gateway initialized');
  }

  handleConnection(client: AuthenticatedSocket) {
    const user = client.data?.user;

    if (user) {
      client.join(`user:${user.sub}`);
      for (const role of user.roles) client.join(`role:${role}`);
      this.logger.log(
        `Client connected: ${client.id} (user: ${user.sub}, roles: ${user.roles.join(',')})`,
      );
    } else {
      this.logger.log(`Client connected: ${client.id} (anonymous)`);
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    const user = client.data?.user;
    const userId = user?.sub || 'unknown';
    this.logger.log(`Client disconnected: ${client.id} (user: ${userId})`);
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage(WsEvents.JOIN_ROOM)
  handleJoinRoom(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() payload: unknown) {
    const result = joinRoomSchema.safeParse(payload);
    if (!result.success) {
      throw new WsException({
        message: 'Invalid payload',
        details: result.error.issues,
      });
    }

    const { room } = result.data;
    client.join(room);
    this.logger.debug(`Client ${client.id} joined room: ${room}`);
    return { event: WsEvents.JOIN_ROOM, data: { room, joined: true } };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage(WsEvents.LEAVE_ROOM)
  handleLeaveRoom(@ConnectedSocket() client: AuthenticatedSocket, @MessageBody() payload: unknown) {
    const result = leaveRoomSchema.safeParse(payload);
    if (!result.success) {
      throw new WsException({
        message: 'Invalid payload',
        details: result.error.issues,
      });
    }

    const { room } = result.data;
    client.leave(room);
    this.logger.debug(`Client ${client.id} left room: ${room}`);
    return { event: WsEvents.LEAVE_ROOM, data: { room, left: true } };
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage(WsEvents.PING)
  handlePing() {
    return { event: WsEvents.PONG, data: { timestamp: Date.now() } };
  }

  async onModuleDestroy() {
    if (!this.server) return;

    this.logger.log('Shutting down WebSocket server...');
    try {
      const sockets = await this.server.fetchSockets();
      for (const socket of sockets) {
        socket.emit(WsEvents.NOTIFICATION, {
          type: 'server',
          message: 'Server is shutting down',
        });
        socket.disconnect(true);
      }
    } catch {
      this.logger.warn('Could not fetch sockets during shutdown, skipping graceful disconnect');
    }
    this.logger.log('WebSocket server closed');
  }
}
