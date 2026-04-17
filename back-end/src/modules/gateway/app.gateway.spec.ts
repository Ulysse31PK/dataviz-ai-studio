import { AppConfigService } from '@config/config.service';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AppGateway } from './app.gateway';
import { GatewayService } from './gateway.service';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { AuthenticatedSocket, WsEvents } from './types/socket.types';

describe('AppGateway', () => {
  let gateway: AppGateway;
  let gatewayService: GatewayService;

  const mockJwtService = {
    verify: jest.fn(),
  };

  const mockConfig = {
    jwt: {
      accessSecret: 'test-secret',
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppGateway,
        GatewayService,
        WsJwtGuard,
        { provide: JwtService, useValue: mockJwtService },
        { provide: AppConfigService, useValue: mockConfig },
      ],
    }).compile();

    gateway = module.get<AppGateway>(AppGateway);
    gatewayService = module.get<GatewayService>(GatewayService);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
    expect(gatewayService).toBeDefined();
  });

  describe('handleConnection', () => {
    it('should join user to personal and role rooms', () => {
      const mockJoin = jest.fn();
      const mockDisconnect = jest.fn();
      const client = {
        id: 'socket-1',
        data: { user: { sub: 'user-123', email: 'test@example.com', roles: ['USER'] } },
        join: mockJoin,
        disconnect: mockDisconnect,
      } as unknown as AuthenticatedSocket;

      gateway.handleConnection(client);

      expect(mockJoin).toHaveBeenCalledWith('user:user-123');
      expect(mockJoin).toHaveBeenCalledWith('role:USER');
      expect(mockDisconnect).not.toHaveBeenCalled();
    });

    it('should allow anonymous client without user data', () => {
      const mockJoin = jest.fn();
      const mockDisconnect = jest.fn();
      const client = {
        id: 'socket-2',
        data: {},
        join: mockJoin,
        disconnect: mockDisconnect,
      } as unknown as AuthenticatedSocket;

      gateway.handleConnection(client);

      expect(mockDisconnect).not.toHaveBeenCalled();
      expect(mockJoin).not.toHaveBeenCalled();
    });
  });

  describe('handleJoinRoom', () => {
    it('should join a valid room', () => {
      const mockJoin = jest.fn();
      const client = {
        id: 'socket-1',
        data: { user: { sub: 'user-123', email: 'test@example.com', roles: ['USER'] } },
        join: mockJoin,
      } as unknown as AuthenticatedSocket;

      const result = gateway.handleJoinRoom(client, { room: 'test-room' });

      expect(mockJoin).toHaveBeenCalledWith('test-room');
      expect(result).toEqual({
        event: WsEvents.JOIN_ROOM,
        data: { room: 'test-room', joined: true },
      });
    });

    it('should reject invalid room names', () => {
      const client = {
        id: 'socket-1',
        data: { user: { sub: 'user-123', email: 'test@example.com', roles: ['USER'] } },
      } as unknown as AuthenticatedSocket;

      expect(() => gateway.handleJoinRoom(client, { room: 'invalid room!' })).toThrow();
    });
  });

  describe('handlePing', () => {
    it('should return pong with timestamp', () => {
      const result = gateway.handlePing();

      expect(result.event).toBe(WsEvents.PONG);
      expect(result.data).toHaveProperty('timestamp');
      expect(typeof result.data.timestamp).toBe('number');
    });
  });

  describe('GatewayService', () => {
    it('should report not connected when no server set', () => {
      expect(gatewayService.isConnected()).toBe(false);
      expect(gatewayService.getConnectedClientsCount()).toBe(0);
    });

    it('should report connected when server is set', () => {
      const mockServer = {
        sockets: { sockets: new Map() },
      };
      gatewayService.setServer(mockServer as unknown as import('socket.io').Server);

      expect(gatewayService.isConnected()).toBe(true);
      expect(gatewayService.getConnectedClientsCount()).toBe(0);
    });

    it('should emit to user room', () => {
      const mockEmit = jest.fn();
      const mockServer = {
        to: jest.fn().mockReturnValue({ emit: mockEmit }),
        sockets: { sockets: new Map() },
      };
      gatewayService.setServer(mockServer as unknown as import('socket.io').Server);

      gatewayService.emitToUser('user-123', 'test-event', { data: true });

      expect(mockServer.to).toHaveBeenCalledWith('user:user-123');
      expect(mockEmit).toHaveBeenCalledWith('test-event', { data: true });
    });

    it('should emit to role room', () => {
      const mockEmit = jest.fn();
      const mockServer = {
        to: jest.fn().mockReturnValue({ emit: mockEmit }),
        sockets: { sockets: new Map() },
      };
      gatewayService.setServer(mockServer as unknown as import('socket.io').Server);

      gatewayService.emitToRole('ADMIN', 'test-event', { data: true });

      expect(mockServer.to).toHaveBeenCalledWith('role:ADMIN');
      expect(mockEmit).toHaveBeenCalledWith('test-event', { data: true });
    });

    it('should broadcast to all clients', () => {
      const mockEmit = jest.fn();
      const mockServer = {
        emit: mockEmit,
        sockets: { sockets: new Map() },
      };
      gatewayService.setServer(mockServer as unknown as import('socket.io').Server);

      gatewayService.broadcast('test-event', { data: true });

      expect(mockEmit).toHaveBeenCalledWith('test-event', { data: true });
    });
  });
});
