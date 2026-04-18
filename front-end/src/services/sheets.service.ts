import apiClient from '@/lib/api';

export interface SheetsConfig {
  id: string;
  tenantId: string;
  spreadsheetId: string;
  syncDirection: 'PULL' | 'PUSH' | 'BIDIRECTIONAL';
  syncSchedule: string;
  lastSyncedAt: string | null;
  mappings: Record<string, string>;
  isEnabled: boolean;
}

export const sheetsService = {
  async getConfig(): Promise<SheetsConfig | null> {
    try {
      const { data } = await apiClient.get<{ success: true; data: SheetsConfig }>('/sheets/config');
      return data.data;
    } catch {
      return null;
    }
  },

  async setupConfig(payload: {
    spreadsheetId: string;
    syncDirection?: 'PULL' | 'PUSH' | 'BIDIRECTIONAL';
    mappings?: Record<string, string>;
  }): Promise<SheetsConfig> {
    const { data } = await apiClient.post<{ success: true; data: SheetsConfig }>(
      '/sheets/config',
      payload,
    );
    return data.data;
  },

  async syncNow(): Promise<{ jobId: string; status: string; direction: string }> {
    const { data } = await apiClient.post('/sheets/sync-now');
    return data.data;
  },

  async disable(): Promise<void> {
    await apiClient.delete('/sheets/config');
  },
};
