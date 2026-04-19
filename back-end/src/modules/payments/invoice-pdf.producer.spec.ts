/**
 * InvoicePdfProducer — unit tests
 *
 * Verifies that enqueue() adds a 'generate' job with correct data and retry config.
 */
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { INVOICE_PDF_QUEUE } from './invoice-pdf.processor';
import { InvoicePdfProducer } from './invoice-pdf.producer';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const INVOICE_ID = 'inv-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('InvoicePdfProducer', () => {
  let producer: InvoicePdfProducer;
  let mockQueue: { add: jest.Mock };

  beforeEach(async () => {
    mockQueue = { add: jest.fn().mockResolvedValue({ id: 'job-001' }) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoicePdfProducer,
        { provide: getQueueToken(INVOICE_PDF_QUEUE), useValue: mockQueue },
      ],
    }).compile();

    producer = module.get(InvoicePdfProducer);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('enqueues a "generate" job with invoiceId and tenantId', async () => {
    await producer.enqueue({ invoiceId: INVOICE_ID, tenantId: TENANT_ID });

    expect(mockQueue.add).toHaveBeenCalledWith(
      'generate',
      { invoiceId: INVOICE_ID, tenantId: TENANT_ID },
      expect.objectContaining({ attempts: 3 }),
    );
  });

  it('configures exponential backoff with 3 second delay', async () => {
    await producer.enqueue({ invoiceId: INVOICE_ID, tenantId: TENANT_ID });

    const options = mockQueue.add.mock.calls[0][2];
    expect(options.backoff).toEqual({ type: 'exponential', delay: 3000 });
  });

  it('does not throw on success', async () => {
    await expect(
      producer.enqueue({ invoiceId: INVOICE_ID, tenantId: TENANT_ID }),
    ).resolves.toBeUndefined();
  });
});
