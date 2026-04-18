import apiClient from '@/lib/api';

export interface Product {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  unitPrice: number;
  stock: number | null;
  lowStockThreshold: number | null;
  category: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface ProductsFilter {
  search?: string;
  category?: string;
  lowStock?: boolean;
  isActive?: boolean;
  page?: number;
  limit?: number;
}

export const productsService = {
  async list(filter: ProductsFilter = {}) {
    const { data } = await apiClient.get('/products', { params: filter });
    return data.data as { products: Product[]; total: number; page: number; limit: number };
  },

  async get(id: string): Promise<Product> {
    const { data } = await apiClient.get(`/products/${id}`);
    return data.data;
  },

  async create(payload: Partial<Product>): Promise<Product> {
    const { data } = await apiClient.post('/products', payload);
    return data.data;
  },

  async update(id: string, payload: Partial<Product>): Promise<Product> {
    const { data } = await apiClient.patch(`/products/${id}`, payload);
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/products/${id}`);
  },
};
