import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { QUEUE_NAMES } from '../queue.constants';
import { MailQueueProducer } from './mail-queue.producer';

const mockQueue = { add: jest.fn() };

describe('MailQueueProducer', () => {
  let producer: MailQueueProducer;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQueue.add.mockResolvedValue({ id: 'job-1' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailQueueProducer,
        { provide: getQueueToken(QUEUE_NAMES.MAIL), useValue: mockQueue },
      ],
    }).compile();

    producer = module.get<MailQueueProducer>(MailQueueProducer);
  });

  describe('sendWelcomeEmail', () => {
    it('enqueue un job "welcome" avec email et name', async () => {
      await producer.sendWelcomeEmail({ email: 'alice@example.com', name: 'Alice' });

      expect(mockQueue.add).toHaveBeenCalledWith(
        'welcome',
        expect.objectContaining({ email: 'alice@example.com', name: 'Alice' }),
      );
    });
  });

  describe('sendPasswordResetEmail', () => {
    it('enqueue un job "password-reset" avec le resetLink pré-construit', async () => {
      const resetLink = 'http://localhost:3000/reset-password?token=tok123';
      await producer.sendPasswordResetEmail({
        userId: 'u1',
        email: 'bob@example.com',
        name: 'Bob',
        resetLink,
      });

      expect(mockQueue.add).toHaveBeenCalledWith(
        'password-reset',
        expect.objectContaining({ resetLink, email: 'bob@example.com' }),
      );
    });

    it("ne transmet pas de token brut — uniquement le resetLink", async () => {
      await producer.sendPasswordResetEmail({
        userId: 'u1',
        email: 'bob@example.com',
        name: 'Bob',
        resetLink: 'http://localhost:3000/reset-password?token=xyz',
      });

      const jobData = mockQueue.add.mock.calls[0][1];
      expect(jobData).not.toHaveProperty('resetToken');
    });
  });

  describe('sendReRegistrationWarningEmail', () => {
    it('enqueue un job "re-registration-warning"', async () => {
      await producer.sendReRegistrationWarningEmail({ email: 'carol@example.com', name: 'Carol' });

      expect(mockQueue.add).toHaveBeenCalledWith(
        're-registration-warning',
        expect.objectContaining({ email: 'carol@example.com', name: 'Carol' }),
      );
    });
  });
});
