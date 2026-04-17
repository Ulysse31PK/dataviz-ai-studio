import { Test, TestingModule } from '@nestjs/testing';
import { MAIL_PROVIDER_TOKEN } from './mail.constants';
import { IMailProvider, MailResult } from './providers/mail-provider.interface';
import { MailService } from './mail.service';

const mockProvider: jest.Mocked<IMailProvider> = {
  sendMail: jest.fn(),
};

describe('MailService', () => {
  let service: MailService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        { provide: MAIL_PROVIDER_TOKEN, useValue: mockProvider },
      ],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  it('should delegate to the injected provider', async () => {
    const result: MailResult = { success: true, messageId: 'msg-001' };
    mockProvider.sendMail.mockResolvedValue(result);

    const options = { to: 'user@example.com', subject: 'Hello', html: '<p>Hi</p>' };
    const response = await service.sendMail(options);

    expect(mockProvider.sendMail).toHaveBeenCalledWith(options);
    expect(response).toEqual(result);
  });

  it('should propagate provider errors', async () => {
    mockProvider.sendMail.mockRejectedValue(new Error('SMTP unavailable'));

    await expect(
      service.sendMail({ to: 'user@example.com', subject: 'Fail', html: '' }),
    ).rejects.toThrow('SMTP unavailable');
  });

  it('should return failure result from provider without throwing', async () => {
    const result: MailResult = { success: false, error: 'Rejected by server' };
    mockProvider.sendMail.mockResolvedValue(result);

    const response = await service.sendMail({ to: 'bounce@example.com', subject: 'Test', html: '' });
    expect(response.success).toBe(false);
    expect(response.error).toBe('Rejected by server');
  });
});
