import apiClient from '@/lib/api';

export interface TransactionItem {
  id: string;
  productId: string;
  product: { id: string; name: string; unit: string };
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Transaction {
  id: string;
  reference: string;
  type: 'SALE' | 'PURCHASE' | 'REFUND';
  status: 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
  customerId: string | null;
  customer: { id: string; name: string } | null;
  items: TransactionItem[];
  totalAmount: number;
  paymentMethod: string | null;
  occurredAt: string;
  createdByAgent: boolean;
  createdAt: string;
}

export interface TransactionsFilter {
  type?: 'SALE' | 'PURCHASE' | 'REFUND';
  status?: 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
  customerId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export const transactionsService = {
  async list(filter: TransactionsFilter = {}) {
    const { data } = await apiClient.get('/transactions', { params: filter });
    return data.data as { transactions: Transaction[]; total: number; page: number; limit: number };
  },

  async get(id: string): Promise<Transaction> {
    const { data } = await apiClient.get(`/transactions/${id}`);
    return data.data;
  },

  async cancel(id: string): Promise<Transaction> {
    const { data } = await apiClient.post(`/transactions/${id}/cancel`);
    return data.data;
  },
};
