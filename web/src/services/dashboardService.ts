import type { DashboardSummary } from '../types/dashboard.types';
import { apiRequest } from './apiClient';

export const dashboardService = {
  async getSummary(year?: number): Promise<DashboardSummary> {
    const query = year ? `?year=${encodeURIComponent(year)}` : '';
    const response = await apiRequest<DashboardSummary>(`/api/v1/dashboard/summary${query}`, {
      method: 'GET',
    });
    return response.data;
  },
};
