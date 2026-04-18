import apiClient from '@/lib/api';

export type ReportStatus = 'PENDING' | 'GENERATING' | 'READY' | 'FAILED';

export interface Report {
  reportId: string;
  status: ReportStatus;
  url?: string;
}

export const reportsService = {
  async generate(params?: { from?: string; to?: string; type?: string }): Promise<Report> {
    const { data } = await apiClient.post<{ success: true; data: Report }>('/reports', params);
    return data.data;
  },

  async getStatus(reportId: string): Promise<Report> {
    const { data } = await apiClient.get<{ success: true; data: Report }>(`/reports/${reportId}`);
    return data.data;
  },
};
