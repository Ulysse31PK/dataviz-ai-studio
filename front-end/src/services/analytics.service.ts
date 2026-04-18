import apiClient from '@/lib/api';

export interface RevenueDataPoint {
  period: string;
  total: number;
  count: number;
}

export interface TopProduct {
  productId: string;
  name: string;
  totalQty: number;
  totalRevenue: number;
}

export interface StockAlert {
  id: string;
  name: string;
  unit: string;
  stock: string;
  lowStockThreshold: string;
}

export const analyticsService = {
  async getRevenue(period: 'day' | 'week' | 'month' | 'year' = 'month'): Promise<RevenueDataPoint[]> {
    const { data } = await apiClient.get('/analytics/revenue', { params: { period } });
    return data.data;
  },

  async getTopProducts(limit = 10): Promise<TopProduct[]> {
    const { data } = await apiClient.get('/analytics/top-products', { params: { limit } });
    return data.data;
  },

  async getStockAlerts(): Promise<StockAlert[]> {
    const { data } = await apiClient.get('/analytics/stock-alerts');
    return data.data;
  },
};
