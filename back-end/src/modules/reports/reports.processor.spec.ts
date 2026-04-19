/**
 * ReportsProcessor — unit tests
 *
 * Verifies the BullMQ processor:
 * - generates PDF, uploads to storage, emits report.ready WebSocket event on success
 * - marks report FAILED and rethrows on error
 */

// Mock pdfkit dynamic require before imports
jest.mock('pdfkit', () => {
  const mockDoc = {
    on: jest.fn().mockImplementation(function (this: unknown, event: string, cb: (data?: unknown) => void) {
      if (event === 'end') {
        // Schedule the end event asynchronously so doc.end() triggers it
        (this as { _endCallback?: () => void })._endCallback = cb;
      }
      return this;
    }),
    end: jest.fn().mockImplementation(function (this: { _endCallback?: () => void }) {
      if (this._endCallback) this._endCallback();
    }),
    fontSize: jest.fn().mockReturnThis(),
    font: jest.fn().mockReturnThis(),
    text: jest.fn().mockReturnThis(),
    moveDown: jest.fn().mockReturnThis(),
    moveTo: jest.fn().mockReturnThis(),
    lineTo: jest.fn().mockReturnThis(),
    strokeColor: jest.fn().mockReturnThis(),
    stroke: jest.fn().mockReturnThis(),
    fillColor: jest.fn().mockReturnThis(),
    y: 100,
    currentLineHeight: jest.fn().mockReturnValue(14),
  };
  return jest.fn(() => mockDoc);
});

import { PrismaService } from '@database/prisma.service';
import { GatewayService } from '@modules/gateway/gateway.service';
import { StorageService } from '@modules/storage/storage.service';
import { Test, TestingModule } from '@nestjs/testing';
import { Job } from 'bullmq';
import { mockDeep, DeepMockProxy } from 'jest-mock-extended';
import { ReportJob, ReportsService } from './reports.service';
import { ReportsProcessor } from './reports.processor';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REPORT_ID = 'rpt-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SIGNED_URL = 'https://storage.dataviz.studio/reports/rpt-aaa.pdf?token=sig';

const mockJob = (data: ReportJob): Partial<Job<ReportJob>> => ({
  id: 'bullmq-job-001',
  data,
});

describe('ReportsProcessor', () => {
  let processor: ReportsProcessor;
  let prisma: DeepMockProxy<PrismaService>;
  let storage: { upload: jest.Mock; getSignedUrl: jest.Mock };
  let reportsService: { updateReport: jest.Mock };
  let gatewayService: { emitToRoom: jest.Mock };

  const baseJobData: ReportJob = {
    reportId: REPORT_ID,
    tenantId: TENANT_ID,
    userId: 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    type: 'TRANSACTIONS',
    filters: {},
  };

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();
    storage = { upload: jest.fn().mockResolvedValue(undefined), getSignedUrl: jest.fn().mockResolvedValue(SIGNED_URL) };
    reportsService = { updateReport: jest.fn() };
    gatewayService = { emitToRoom: jest.fn() };

    (prisma.client.tenant.findUnique as jest.Mock).mockResolvedValue({
      id: TENANT_ID,
      name: 'La Maison du Poisson',
      currency: 'XOF',
    });
    (prisma.client.transaction.findMany as jest.Mock).mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsProcessor,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
        { provide: ReportsService, useValue: reportsService },
        { provide: GatewayService, useValue: gatewayService },
      ],
    }).compile();

    processor = module.get(ReportsProcessor);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('uploads PDF to storage with correct filename', async () => {
    await processor.process(mockJob(baseJobData) as Job<ReportJob>);

    expect(storage.upload).toHaveBeenCalledWith(
      `reports/${TENANT_ID}/${REPORT_ID}.pdf`,
      expect.any(Buffer),
      'application/pdf',
    );
  });

  it('marks report as READY with signed URL', async () => {
    await processor.process(mockJob(baseJobData) as Job<ReportJob>);

    expect(reportsService.updateReport).toHaveBeenCalledWith(REPORT_ID, 'READY', SIGNED_URL);
  });

  it('emits report.ready WebSocket event to tenant room', async () => {
    await processor.process(mockJob(baseJobData) as Job<ReportJob>);

    expect(gatewayService.emitToRoom).toHaveBeenCalledWith(
      `tenant:${TENANT_ID}`,
      'report.ready',
      expect.objectContaining({ reportId: REPORT_ID, url: SIGNED_URL }),
    );
  });

  it('gets signed URL with 24-hour TTL', async () => {
    await processor.process(mockJob(baseJobData) as Job<ReportJob>);

    expect(storage.getSignedUrl).toHaveBeenCalledWith(
      `reports/${TENANT_ID}/${REPORT_ID}.pdf`,
      24 * 60 * 60,
    );
  });

  it('marks report FAILED and rethrows on error', async () => {
    storage.upload.mockRejectedValueOnce(new Error('MinIO unavailable'));

    await expect(
      processor.process(mockJob(baseJobData) as Job<ReportJob>),
    ).rejects.toThrow('MinIO unavailable');

    expect(reportsService.updateReport).toHaveBeenCalledWith(REPORT_ID, 'FAILED');
  });
});
