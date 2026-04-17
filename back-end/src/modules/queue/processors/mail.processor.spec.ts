import { MailService } from '@modules/mail/mail.service';
import { Test, TestingModule } from '@nestjs/testing';
import { Job } from 'bullmq';
import { MailProcessor } from './mail.processor';

const mockMailService = { sendMail: jest.fn() };

function makeJob(name: string, data: Record<string, unknown>): Job {
  return { id: 'job-1', name, data } as unknown as Job;
}

describe('MailProcessor', () => {
  let processor: MailProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockMailService.sendMail.mockResolvedValue({ success: true });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailProcessor,
        { provide: MailService, useValue: mockMailService },
      ],
    }).compile();

    processor = module.get<MailProcessor>(MailProcessor);
  });

  describe('process() — welcome', () => {
    it('should send a welcome email with the user name', async () => {
      const job = makeJob('welcome', { email: 'alice@example.com', name: 'Alice', correlationId: 'corr-1' });
      await processor.process(job);

      expect(mockMailService.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'alice@example.com',
          subject: expect.stringContaining('Welcome'),
        }),
      );
    });
  });

  describe('process() — password-reset', () => {
    it('should send a password reset email using the pre-built resetLink', async () => {
      const resetLink = 'http://localhost:3000/reset-password?token=tok123';
      const job = makeJob('password-reset', {
        email: 'bob@example.com',
        name: 'Bob',
        resetLink,
        correlationId: 'corr-2',
      });
      await processor.process(job);

      expect(mockMailService.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'bob@example.com',
          subject: expect.stringContaining('Password Reset'),
          html: expect.stringContaining(resetLink),
        }),
      );
    });

    it('should pass resetLink verbatim — no URL construction in processor', async () => {
      const resetLink = 'https://app.example.com/reset-password?token=abc';
      const job = makeJob('password-reset', {
        email: 'bob@example.com',
        name: 'Bob',
        resetLink,
        correlationId: 'c',
      });
      await processor.process(job);

      const call = mockMailService.sendMail.mock.calls[0][0];
      expect(call.html).toContain(resetLink);
    });
  });

  describe('process() — re-registration-warning', () => {
    it('should send a re-registration warning email', async () => {
      const job = makeJob('re-registration-warning', {
        email: 'carol@example.com',
        name: 'Carol',
        correlationId: 'corr-3',
      });
      await processor.process(job);

      expect(mockMailService.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'carol@example.com',
          subject: expect.stringContaining('Account Already Exists'),
        }),
      );
    });
  });

  describe('process() — unknown job type', () => {
    it('should not call sendMail for unknown job types', async () => {
      const job = makeJob('unknown-type', { correlationId: 'c' });
      await processor.process(job);
      expect(mockMailService.sendMail).not.toHaveBeenCalled();
    });
  });
});
