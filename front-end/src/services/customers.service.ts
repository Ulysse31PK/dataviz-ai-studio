import apiClient from '@/lib/api';

export interface Customer {
  id: string;
  name: string;
  type: 'INDIVIDUAL' | 'BUSINESS';
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface CreateCustomerPayload {
  name: string;
  type?: 'INDIVIDUAL' | 'BUSINESS';
  email?: string;
  phone?: string;
  address?: string;
}

export const customersService = {
  async list(params?: { search?: string; page?: number; limit?: number }) {
    const { data } = await apiClient.get<{
      success: true;
      data: { customers: Customer[]; total: number };
    }>('/customers', { params });
    return data.data;
  },

  async get(id: string): Promise<Customer> {
    const { data } = await apiClient.get<{ success: true; data: Customer }>(`/customers/${id}`);
    return data.data;
  },

  async create(payload: CreateCustomerPayload): Promise<Customer> {
    const { data } = await apiClient.post<{ success: true; data: Customer }>('/customers', payload);
    return data.data;
  },

  async update(id: string, payload: Partial<CreateCustomerPayload>): Promise<Customer> {
    const { data } = await apiClient.patch<{ success: true; data: Customer }>(`/customers/${id}`, payload);
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/customers/${id}`);
  },
};
