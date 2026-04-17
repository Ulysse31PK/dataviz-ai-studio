import { Injectable, Logger } from '@nestjs/common';
import { Server } from 'socket.io';

@Injectable()
export class GatewayService {
  private readonly logger = new Logger(GatewayService.name);
  private server: Server | undefined;

  setServer(server: Server) {
    this.server = server;
  }

  getServer(): Server | undefined {
    return this.server;
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    if (!this.server) return;
    this.server.to(`user:${userId}`).emit(event, payload);
    this.logger.debug(`Emitted "${event}" to user:${userId}`);
  }

  emitToRole(role: string, event: string, payload: unknown): void {
    if (!this.server) return;
    this.server.to(`role:${role}`).emit(event, payload);
    this.logger.debug(`Emitted "${event}" to role:${role}`);
  }

  emitToRoom(room: string, event: string, payload: unknown): void {
    if (!this.server) return;
    this.server.to(room).emit(event, payload);
    this.logger.debug(`Emitted "${event}" to room:${room}`);
  }

  broadcast(event: string, payload: unknown): void {
    if (!this.server) return;
    this.server.emit(event, payload);
    this.logger.debug(`Broadcast "${event}"`);
  }

  isConnected(): boolean {
    return !!this.server;
  }

  getConnectedClientsCount(): number {
    if (!this.server) return 0;
    const sockets = this.server.sockets;
    // When server is a Namespace, sockets is directly a Map
    // When server is a Server, sockets is a Namespace whose .sockets is a Map
    if (sockets instanceof Map) {
      return sockets.size;
    }
    return sockets.sockets?.size ?? 0;
  }
}
