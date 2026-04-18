import apiClient from '@/lib/api';

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  industry: string;
  currency: string;
  timezone: string;
  logoUrl: string | null;
  primaryColor: string | null;
  subscription?: {
    plan: string;
    status: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string;
  } | null;
}

export interface UpdateTenantBrandingPayload {
  name?: string;
  logoUrl?: string;
  primaryColor?: string;
  currency?: string;
  timezone?: string;
}

export const tenantService = {
  async getMyTenant(): Promise<Tenant> {
    const { data } = await apiClient.get<{ success: true; data: Tenant }>('/tenants/me');
    return data.data;
  },

  async updateBranding(payload: UpdateTenantBrandingPayload): Promise<Tenant> {
    const { data } = await apiClient.patch<{ success: true; data: Tenant }>('/tenants/me', payload);
    return data.data;
  },

  async listTenants(page = 1, limit = 20) {
    const { data } = await apiClient.get('/tenants', { params: { page, limit } });
    return data.data;
  },
};
