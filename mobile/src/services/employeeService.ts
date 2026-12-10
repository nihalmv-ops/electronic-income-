import type { EmployeeListItem, EmployeeProfileResponse } from '../types/payroll.types';
import type { EmployeeWorkHistoryResponse } from '../types/work.types';
import { apiRequest } from './apiClient';

export interface CreateEmployeePayload {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  role: 'electrician' | 'senior_electrician' | 'helper' | 'technician';
  salaryType: 'monthly' | 'daily';
  baseSalary?: number;
  monthlySalary?: number;
  dailyWage?: number;
  joiningDate?: string;
  isActive?: boolean;
  notes?: string;
}

export type UpdateEmployeePayload = Partial<CreateEmployeePayload>;

export const employeeService = {
  async list(
    activeOnlyOrFilters?:
      | boolean
      | {
          status?: 'all' | 'active' | 'inactive';
          salaryType?: 'all' | 'monthly' | 'daily';
          search?: string;
        }
  ): Promise<EmployeeListItem[]> {
    const params = new URLSearchParams();
    if (typeof activeOnlyOrFilters === 'boolean') {
      if (activeOnlyOrFilters) params.set('activeOnly', 'true');
    } else if (activeOnlyOrFilters) {
      if (activeOnlyOrFilters.status && activeOnlyOrFilters.status !== 'all') {
        params.set('status', activeOnlyOrFilters.status);
      }
      if (activeOnlyOrFilters.salaryType && activeOnlyOrFilters.salaryType !== 'all') {
        params.set('salaryType', activeOnlyOrFilters.salaryType);
      }
      if (activeOnlyOrFilters.search?.trim()) {
        params.set('search', activeOnlyOrFilters.search.trim());
      }
    }

    const qs = params.toString();
    const response = await apiRequest<{ items: EmployeeListItem[] }>(
      `/api/employees${qs ? `?${qs}` : ''}`,
      { method: 'GET' }
    );
    return response.data.items;
  },

  async getProfile(employeeId: string): Promise<EmployeeProfileResponse> {
    const response = await apiRequest<EmployeeProfileResponse>(`/api/employees/${employeeId}`, {
      method: 'GET',
    });
    return response.data;
  },

  async create(payload: CreateEmployeePayload): Promise<EmployeeListItem> {
    const response = await apiRequest<{ employee: EmployeeListItem }>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data.employee;
  },

  async update(employeeId: string, payload: UpdateEmployeePayload): Promise<EmployeeListItem> {
    const response = await apiRequest<{ employee: EmployeeListItem }>(
      `/api/employees/${employeeId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return response.data.employee;
  },

  async updateStatus(employeeId: string, isActive: boolean): Promise<EmployeeListItem> {
    const response = await apiRequest<{ employee: EmployeeListItem }>(
      `/api/employees/${employeeId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }
    );
    return response.data.employee;
  },

  async getWorkHistory(employeeId: string): Promise<EmployeeWorkHistoryResponse> {
    const response = await apiRequest<EmployeeWorkHistoryResponse>(
      `/api/employees/${employeeId}/works`,
      { method: 'GET' }
    );
    return response.data;
  },

  async delete(employeeId: string, force = false): Promise<{ id: string; employeeCode: string }> {
    const response = await apiRequest<{ id: string; employeeCode: string }>(
      `/api/employees/${employeeId}?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },
};
