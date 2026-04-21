/**
 * QueueService — unit tests
 *
 * Verifies that addJob enqueues a job with the correct data,
 * including correlationId injection from AsyncLocalStorage.
 */
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { QUEUE_NAMES } from './queue.constants';
import { QueueService } from './queue.service';

// ── Mock requestStore (AsyncLocalStorage) ────────────────────────────────────

jest.mock('@common/middleware/correlation-id.middleware', () => ({
  requestStore: {
    getStore: jest.fn(),
  },
}));

import { requestStore } from '@common/middleware/correlation-id.middleware';

const mockRequestStore = requestStore as unknown as { getStore: jest.Mock };

describe('QueueService', () => {
  let service: QueueService;
  let mockQueue: { add: jest.Mock };

  beforeEach(async () => {
    mockQueue = { add: jest.fn().mockResolvedValue({ id: 'job-001' }) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QueueService,
        {
          provide: getQueueToken(QUEUE_NAMES.DEFAULT),
          useValue: mockQueue,
        },
      ],
    }).compile();

    service = module.get(QueueService);
    jest.clearAllMocks();
  });

  // ── addJob ─────────────────────────────────────────────────────────────────

  describe('addJob', () => {
    it('calls queue.add with job name and data', async () => {
      mockRequestStore.getStore.mockReturnValue(undefined);

      await service.addJob('welcome', { email: 'user@test.com', name: 'User' });

      expect(mockQueue.add).toHaveBeenCalledWith(
        'welcome',
        expect.objectContaining({
          email: 'user@test.com',
          name: 'User',
        }),
        undefined,
      );
    });

    it('injects correlationId from AsyncLocalStorage when available', async () => {
      mockRequestStore.getStore.mockReturnValue({ correlationId: 'corr-xyz-123' });

      await service.addJob('password-reset', { email: 'u@example.com', resetLink: 'https://...' });

      expect(mockQueue.add).toHaveBeenCalledWith(
        'password-reset',
        expect.objectContaining({ correlationId: 'corr-xyz-123' }),
        undefined,
      );
    });

    it('correlationId is undefined when no request store available', async () => {
      mockRequestStore.getStore.mockReturnValue(undefined);

      await service.addJob('welcome', { email: 'u@example.com' });

      const callArgs = mockQueue.add.mock.calls[0][1] as Record<string, unknown>;
      expect(callArgs.correlationId).toBeUndefined();
    });

    it('forwards job options to queue.add', async () => {
      mockRequestStore.getStore.mockReturnValue(undefined);

      const options = { attempts: 3, backoff: { type: 'exponential' as const, delay: 1000 } };
      await service.addJob('welcome', {}, options);

      expect(mockQueue.add).toHaveBeenCalledWith('welcome', expect.any(Object), options);
    });

    it('returns the job created by the queue', async () => {
      mockRequestStore.getStore.mockReturnValue(undefined);
      mockQueue.add.mockResolvedValue({ id: 'job-999' });

      const result = await service.addJob('test-job', {});

      expect((result as { id: string }).id).toBe('job-999');
    });
  });
});
