import { generateReportTool } from './generate-report.tool';
import { ToolContext } from './tool.types';

const baseTenantId = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const baseUserId = 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const mockContext = {
  tenantId: baseTenantId,
  userId: baseUserId,
  conversationId: 'conv-1',
  services: {
    reports: {
      generateReport: jest.fn().mockResolvedValue({
        reportId: 'rpt-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        status: 'PENDING',
      }),
    },
  },
} as unknown as ToolContext;

beforeEach(() => {
  jest.clearAllMocks();
  (mockContext.services.reports.generateReport as jest.Mock).mockResolvedValue({
    reportId: 'rpt-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    status: 'PENDING',
  });
});

describe('generateReportTool', () => {
  it('calls reports.generateReport with tenantId, userId and type', async () => {
    await generateReportTool.handler({ type: 'TRANSACTIONS' }, mockContext);

    expect(mockContext.services.reports.generateReport).toHaveBeenCalledWith(
      baseTenantId,
      baseUserId,
      'TRANSACTIONS',
    );
  });

  it('uses TRANSACTIONS as default type', async () => {
    await generateReportTool.handler({} as never, mockContext);

    expect(mockContext.services.reports.generateReport).toHaveBeenCalledWith(
      baseTenantId,
      baseUserId,
      'TRANSACTIONS',
    );
  });

  it('passes REVENUE type when specified', async () => {
    await generateReportTool.handler({ type: 'REVENUE' }, mockContext);

    expect(mockContext.services.reports.generateReport).toHaveBeenCalledWith(
      baseTenantId,
      baseUserId,
      'REVENUE',
    );
  });

  it('returns reportId and status in result', async () => {
    const result = (await generateReportTool.handler({ type: 'TRANSACTIONS' }, mockContext)) as {
      reportId: string;
      status: string;
      message: string;
    };

    expect(result.reportId).toBe('rpt-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(result.status).toBe('PENDING');
  });

  it('includes a user-facing message in the result', async () => {
    const result = (await generateReportTool.handler({ type: 'TRANSACTIONS' }, mockContext)) as {
      message: string;
    };

    expect(typeof result.message).toBe('string');
    expect(result.message.length).toBeGreaterThan(0);
  });

  it('rejects invalid type value', () => {
    expect(() =>
      generateReportTool.inputSchema.parse({ type: 'INVALID_TYPE' }),
    ).toThrow();
  });
});
