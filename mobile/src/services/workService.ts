import type {
  ListWorksParams,
  ListWorksResponse,
  SaveWorkPayload,
  WorkDetailResponse,
  WorkProfitSummary,
} from '../types/work.types';
import { apiRequest } from './apiClient';

export const workService = {
  async list(params: ListWorksParams = {}): Promise<ListWorksResponse> {
    const searchParams = new URLSearchParams();
    if (params.search?.trim()) searchParams.set('search', params.search.trim());
    if (params.status) searchParams.set('status', params.status);
    if (params.customerId) searchParams.set('customerId', params.customerId);
    if (params.employeeId) searchParams.set('employeeId', params.employeeId);
    if (params.date) searchParams.set('date', params.date);
    if (params.dateFrom) searchParams.set('dateFrom', params.dateFrom);
    if (params.dateTo) searchParams.set('dateTo', params.dateTo);
    if (params.dateField) searchParams.set('dateField', params.dateField);
    if (params.pendingPaymentsOnly) searchParams.set('pendingPaymentsOnly', 'true');
    if (params.completedOnly) searchParams.set('completedOnly', 'true');
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));

    const query = searchParams.toString();
    const response = await apiRequest<ListWorksResponse>(
      `/api/works${query ? `?${query}` : ''}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async create(payload: SaveWorkPayload): Promise<WorkDetailResponse> {
    const response = await apiRequest<WorkDetailResponse>('/api/works', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async getById(id: string): Promise<WorkDetailResponse> {
    const response = await apiRequest<WorkDetailResponse>(`/api/works/${id}`, {
      method: 'GET',
    });
    return response.data;
  },

  async getHistory(id: string): Promise<WorkDetailResponse> {
    const response = await apiRequest<WorkDetailResponse>(`/api/works/${id}/history`, {
      method: 'GET',
    });
    return response.data;
  },

  async getProfit(id: string): Promise<{
    workId: string;
    workNumber: string;
    title: string;
    status: string;
    paymentStatus: string;
    workingDays: number;
    profit: WorkProfitSummary;
  }> {
    const response = await apiRequest<{
      workId: string;
      workNumber: string;
      title: string;
      status: string;
      paymentStatus: string;
      workingDays: number;
      profit: WorkProfitSummary;
    }>(`/api/works/${id}/profit`, { method: 'GET' });
    return response.data;
  },

  async update(id: string, payload: Partial<SaveWorkPayload>): Promise<WorkDetailResponse> {
    const response = await apiRequest<WorkDetailResponse>(`/api/works/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async updateStatus(
    id: string,
    payload: {
      status: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
      actualStartDate?: string;
      completedDate?: string;
      workingDays?: number;
      notes?: string;
    }
  ): Promise<WorkDetailResponse> {
    const response = await apiRequest<WorkDetailResponse>(`/api/works/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async assignEmployees(
    id: string,
    payload: { employeeIds: string[]; notes?: string }
  ): Promise<WorkDetailResponse> {
    const response = await apiRequest<WorkDetailResponse>(`/api/works/${id}/employees`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async delete(id: string, force = false): Promise<{ id: string; workNumber: string }> {
    const response = await apiRequest<{ id: string; workNumber: string }>(
      `/api/works/${id}?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },

  async quickComplete(payload: {
    customerId?: string;
    newCustomer?: { name: string; phone: string };
    title: string;
    place: string;
    workDate?: string;
    receivedAmount: number;
    totalBillAmount?: number;
    paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
    transactionReference?: string;
    expenseAmount: number;
    expenseCategory: string;
    expenseDescription?: string;
    expensePaymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
    notes?: string;
  }) {
    const response = await apiRequest<{
      work: WorkDetailResponse['work'];
      customer: { _id: string; customerId: string; name: string; phone: string };
      income: { _id: string; receiptNumber: string; amount: number } | null;
      expense: { _id: string; expenseId: string; amount: number } | null;
    }>('/api/works/quick-complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },
};
