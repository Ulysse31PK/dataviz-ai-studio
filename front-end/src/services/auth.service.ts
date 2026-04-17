import { apiClient } from '@/lib/api';
import type { LoginResponse } from '@/types/auth.types';

export const authService = {
  login: (email: string, password: string) =>
    apiClient.post<LoginResponse>('/auth/login', { email, password }),

  refresh: (refreshToken: string) =>
    apiClient.post<{ accessToken: string; refreshToken?: string }>(
      '/auth/refresh',
      { refreshToken },
    ),

  logout: () => apiClient.post('/auth/logout'),
};
