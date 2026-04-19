/**
 * GatewayService — unit tests
 *
 * Verifies: setServer, emitToUser, emitToRoom, emitToRole,
 * broadcast, isConnected, getConnectedClientsCount.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { GatewayService } from './gateway.service';

const mockServer = {
  to: jest.fn().mockReturnThis(),
  emit: jest.fn(),
  sockets: {
    sockets: {
      size: 4,
    },
  },
};

describe('GatewayService', () => {
  let service: GatewayService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [GatewayService],
    }).compile();

    service = module.get(GatewayService);
    jest.clearAllMocks();
    // Reset to() chain each time
    mockServer.to.mockReturnThis();
  });

  // ── before server is set ───────────────────────────────────────────────────

  describe('before server is set', () => {
    it('isConnected returns false', () => {
      expect(service.isConnected()).toBe(false);
    });

    it('getConnectedClientsCount returns 0', () => {
      expect(service.getConnectedClientsCount()).toBe(0);
    });

    it('emitToUser does not throw without server', () => {
      expect(() => service.emitToUser('user-1', 'test', {})).not.toThrow();
    });

    it('emitToRoom does not throw without server', () => {
      expect(() => service.emitToRoom('tenant:1', 'update', {})).not.toThrow();
    });
  });

  // ── after server is set ────────────────────────────────────────────────────

  describe('after setServer()', () => {
    beforeEach(() => {
      service.setServer(mockServer as never);
    });

    it('isConnected returns true', () => {
      expect(service.isConnected()).toBe(true);
    });

    it('getServer returns the set server', () => {
      expect(service.getServer()).toBe(mockServer);
    });

    it('getConnectedClientsCount returns socket count', () => {
      expect(service.getConnectedClientsCount()).toBe(4);
    });

    it('emitToUser calls server.to("user:<id>").emit(event, payload)', () => {
      service.emitToUser('user-abc', 'notification', { text: 'Hello' });

      expect(mockServer.to).toHaveBeenCalledWith('user:user-abc');
      expect(mockServer.emit).toHaveBeenCalledWith('notification', { text: 'Hello' });
    });

    it('emitToRole calls server.to("role:<role>").emit(event, payload)', () => {
      service.emitToRole('admin', 'alert', { level: 'high' });

      expect(mockServer.to).toHaveBeenCalledWith('role:admin');
      expect(mockServer.emit).toHaveBeenCalledWith('alert', { level: 'high' });
    });

    it('emitToRoom calls server.to(room).emit(event, payload)', () => {
      service.emitToRoom('tenant:aaaa-1111', 'report.ready', { reportId: 'rpt-1' });

      expect(mockServer.to).toHaveBeenCalledWith('tenant:aaaa-1111');
      expect(mockServer.emit).toHaveBeenCalledWith('report.ready', { reportId: 'rpt-1' });
    });

    it('broadcast calls server.emit directly (no room)', () => {
      service.broadcast('system.maintenance', { minutes: 10 });

      expect(mockServer.emit).toHaveBeenCalledWith('system.maintenance', { minutes: 10 });
      // broadcast does NOT call .to()
      expect(mockServer.to).not.toHaveBeenCalled();
    });
  });
});
