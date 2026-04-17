import { PrismaService } from '@database/prisma.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';

export const REPORTS_QUEUE = 'reports';

export interface ReportJob {
  reportId: string;
  tenantId: string;
  userId: string;
  type: 'TRANSACTIONS' | 'REVENUE';
  filters?: Record<string, unknown>;
}

// In-memory store for report status (replace with DB model in production)
const reportStore = new Map<string, { status: string; url?: string; tenantId: string }>();

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(REPORTS_QUEUE) private readonly reportsQueue: Queue,
  ) {}

  async generateReport(
    tenantId: string,
    userId: string,
    type: 'TRANSACTIONS' | 'REVENUE' = 'TRANSACTIONS',
    filters?: Record<string, unknown>,
  ) {
    const reportId = randomUUID();
    reportStore.set(reportId, { status: 'PENDING', tenantId });

    await this.reportsQueue.add(
      'generate-pdf',
      { reportId, tenantId, userId, type, filters } satisfies ReportJob,
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 20 },
        removeOnFail: { count: 50 },
      },
    );

    return { reportId, status: 'PENDING' };
  }

  getReportStatus(reportId: string, tenantId: string) {
    const report = reportStore.get(reportId);
    if (!report || report.tenantId !== tenantId) {
      throw new NotFoundException('Report not found');
    }
    return report;
  }

  updateReport(reportId: string, status: string, url?: string) {
    const existing = reportStore.get(reportId);
    if (existing) {
      reportStore.set(reportId, { ...existing, status, url });
    }
  }
}
