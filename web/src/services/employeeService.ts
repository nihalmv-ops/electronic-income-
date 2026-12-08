import type { EmployeeSummary, EmployeeWorkHistoryResponse } from '../types/work.types';
import { apiRequest } from './apiClient';

export interface CreateEmployeePayload {
  name: string;
  phone: string;
  role: 'electrician' | 'senior_electrician' | 'helper' | 'technician';
  salaryType: 'monthly' | 'daily';
  baseSalary: number;
}

export const employeeService = {
  async list(activeOnly = true): Promise<EmployeeSummary[]> {
    const query = activeOnly ? '?activeOnly=true' : '';
    const response = await apiRequest<{ items: EmployeeSummary[] }>(`/api/employees${query}`, {
      method: 'GET',
    });
    return response.data.items;
  },

  async create(payload: CreateEmployeePayload): Promise<EmployeeSummary> {
    const response = await apiRequest<{ employee: EmployeeSummary }>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data.employee;
  },

  async getWorkHistory(employeeId: string): Promise<EmployeeWorkHistoryResponse> {
    const response = await apiRequest<EmployeeWorkHistoryResponse>(
      `/api/employees/${employeeId}/works`,
      { method: 'GET' }
    );
    return response.data;
  },
};
