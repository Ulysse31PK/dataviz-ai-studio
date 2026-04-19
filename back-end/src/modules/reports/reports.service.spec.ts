/**
 * ReportsService — unit tests
 *
 * Verifies:
 * - generateReport enqueues a BullMQ job and returns { reportId, status: 'PENDING' }
 * - getReportStatus returns the correct status for own tenant
 * - getReportStatus throws NotFoundException for wrong tenant (isolation)
 * - updateReport correctly updates the in-memory store
 */
import { PrismaService } from '@database/prisma.service';
import { NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { mockDeep } from 'jest-mock-extended';
import { REPORTS_QUEUE, ReportsService } from './reports.service';

const TENANT_A = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TENANT_B = 'tenant-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_ID = 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('ReportsService', () => {
  let service: ReportsService;
  let mockQueue: { add: jest.Mock };

  beforeEach(async () => {
    mockQueue = { add: jest.fn().mockResolvedValue({}) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: PrismaService, useValue: mockDeep<PrismaService>() },
        { provide: getQueueToken(REPORTS_QUEUE), useValue: mockQueue },
      ],
    }).compile();

    service = module.get(ReportsService);
  });

  // ── generateReport ─────────────────────────────────────────────────────────

  describe('generateReport', () => {
    it('returns { reportId, status: PENDING } immediately', async () => {
      const result = await service.generateReport(TENANT_A, USER_ID, 'TRANSACTIONS');

      expect(result.status).toBe('PENDING');
      expect(typeof result.reportId).toBe('string');
      expect(result.reportId).toHaveLength(36); // UUID v4 format
    });

    it('enqueues a "generate-pdf" BullMQ job with correct data', async () => {
      const result = await service.generateReport(TENANT_A, USER_ID, 'REVENUE', { month: '2026-04' });

      expect(mockQueue.add).toHaveBeenCalledWith(
        'generate-pdf',
        expect.objectContaining({
          reportId: result.reportId,
          tenantId: TENANT_A,
          userId: USER_ID,
          type: 'REVENUE',
          filters: { month: '2026-04' },
        }),
        expect.objectContaining({
          attempts: 3,
          backoff: expect.objectContaining({ type: 'exponential' }),
        }),
      );
    });

    it('generates unique reportId for each call', async () => {
      const r1 = await service.generateReport(TENANT_A, USER_ID);
      const r2 = await service.generateReport(TENANT_A, USER_ID);

      expect(r1.reportId).not.toBe(r2.reportId);
    });
  });

  // ── getReportStatus ─────────────────────────────────────────────────────────

  describe('getReportStatus', () => {
    it('returns PENDING status for own tenant right after generation', async () => {
      const { reportId } = await service.generateReport(TENANT_A, USER_ID);

      const status = service.getReportStatus(reportId, TENANT_A);

      expect(status.status).toBe('PENDING');
      expect(status.tenantId).toBe(TENANT_A);
    });

    it('throws NotFoundException for unknown reportId', () => {
      expect(() => service.getReportStatus('nonexistent-id', TENANT_A)).toThrow(NotFoundException);
    });

    it('throws NotFoundException when tenant B tries to access tenant A report (isolation)', async () => {
      const { reportId } = await service.generateReport(TENANT_A, USER_ID);

      // Tenant B should NOT be able to access tenant A's report
      expect(() => service.getReportStatus(reportId, TENANT_B)).toThrow(NotFoundException);
    });
  });

  // ── updateReport ────────────────────────────────────────────────────────────

  describe('updateReport', () => {
    it('transitions report from PENDING to READY with a URL', async () => {
      const { reportId } = await service.generateReport(TENANT_A, USER_ID);
      const signedUrl = 'https://minio.dataviz.studio/reports/tenant-a/report.pdf?X-Amz-Signature=abc';

      service.updateReport(reportId, 'READY', signedUrl);

      const status = service.getReportStatus(reportId, TENANT_A);
      expect(status.status).toBe('READY');
      expect(status.url).toBe(signedUrl);
    });

    it('transitions report to FAILED without URL', async () => {
      const { reportId } = await service.generateReport(TENANT_A, USER_ID);

      service.updateReport(reportId, 'FAILED');

      const status = service.getReportStatus(reportId, TENANT_A);
      expect(status.status).toBe('FAILED');
      expect(status.url).toBeUndefined();
    });

    it('is a no-op for unknown reportId (does not throw)', () => {
      expect(() => service.updateReport('nonexistent', 'READY', 'http://url')).not.toThrow();
    });
  });
});
