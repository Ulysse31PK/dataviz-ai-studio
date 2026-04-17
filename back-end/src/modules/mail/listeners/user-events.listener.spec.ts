import { CACHE_PATTERNS } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { GatewayService } from '@modules/gateway/gateway.service';
import { MailQueueProducer } from '@modules/queue/producers/mail-queue.producer';
import { Test, TestingModule } from '@nestjs/testing';
import { UserEventsListener } from './user-events.listener';

const mockMailQueue = {
  sendWelcomeEmail: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
  sendReRegistrationWarningEmail: jest.fn(),
};

const mockGateway = {
  emitToRole: jest.fn(),
};

const mockCache = {
  delByPattern: jest.fn(),
};

describe('UserEventsListener', () => {
  let listener: UserEventsListener;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserEventsListener,
        { provide: MailQueueProducer, useValue: mockMailQueue },
        { provide: GatewayService, useValue: mockGateway },
        { provide: CacheService, useValue: mockCache },
      ],
    }).compile();

    listener = module.get<UserEventsListener>(UserEventsListener);
  });

  describe('handleUserRegistered', () => {
    const payload = { userId: 'u1', email: 'alice@example.com', name: 'Alice' };

    it('envoie un email de bienvenue', async () => {
      await listener.handleUserRegistered(payload);
      expect(mockMailQueue.sendWelcomeEmail).toHaveBeenCalledWith({
        email: payload.email,
        name: payload.name,
      });
    });

    it('invalide le cache de la liste utilisateurs', async () => {
      await listener.handleUserRegistered(payload);
      expect(mockCache.delByPattern).toHaveBeenCalledWith(CACHE_PATTERNS.USER_LIST);
    });

    it('notifie les admins et super_admins via WebSocket', async () => {
      await listener.handleUserRegistered(payload);
      expect(mockGateway.emitToRole).toHaveBeenCalledTimes(2);
      expect(mockGateway.emitToRole).toHaveBeenCalledWith(
        'ADMIN',
        expect.any(String),
        expect.objectContaining({ userId: payload.userId }),
      );
      expect(mockGateway.emitToRole).toHaveBeenCalledWith(
        'SUPER_ADMIN',
        expect.any(String),
        expect.objectContaining({ userId: payload.userId }),
      );
    });
  });

  describe('handlePasswordResetRequested', () => {
    const payload = {
      userId: 'u2',
      email: 'bob@example.com',
      name: 'Bob',
      resetLink: 'http://localhost:3000/reset-password?token=abc',
    };

    it('envoie un email de reset avec le lien pré-construit', async () => {
      await listener.handlePasswordResetRequested(payload);
      expect(mockMailQueue.sendPasswordResetEmail).toHaveBeenCalledWith({
        userId: payload.userId,
        email: payload.email,
        name: payload.name,
        resetLink: payload.resetLink,
      });
    });
  });

  describe('handleEmailReRegistrationAttempted', () => {
    const payload = { email: 'carol@example.com', name: 'Carol' };

    it("envoie un email d'avertissement de ré-inscription", async () => {
      await listener.handleEmailReRegistrationAttempted(payload);
      expect(mockMailQueue.sendReRegistrationWarningEmail).toHaveBeenCalledWith({
        email: payload.email,
        name: payload.name,
      });
    });
  });
});
