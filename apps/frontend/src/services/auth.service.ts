import { apiClient } from '@/lib/api-client';
import { LoginCredentials, LoginResponse, UserProfile } from '@/types/auth';

export const authService = {
  login: async (credentials: LoginCredentials): Promise<LoginResponse> => {
    const res = await apiClient.post<{ data: LoginResponse }>('/auth/login', {
      username: credentials.username,
      password: credentials.password,
    }, {
      // Render Free may take about a minute to wake after an idle period.
      // Keep this longer only for login so other API calls still fail quickly.
      timeout: 90_000,
    });
    // Support uniform response { data: { ... } } or direct response { accessToken, ... }
    return res.data?.data || (res.data as unknown as LoginResponse);
  },

  getMe: async (): Promise<UserProfile> => {
    const res = await apiClient.get<{ data: UserProfile }>('/auth/me');
    return res.data?.data || (res.data as unknown as UserProfile);
  },

  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout');
  },
};
