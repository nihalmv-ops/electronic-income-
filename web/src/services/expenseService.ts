import type {
  ExpenseCategoryItem,
  ExpenseDetailResponse,
  ExpenseReportResponse,
  ExpenseReportType,
  ExpenseSummary,
  ListExpensesParams,
  ListExpensesResponse,
  WorkExpenseSummaryResponse,
} from '../types/expense.types';
import type { PaymentMethod } from '../types/income.types';
import { ApiClientError, apiRequest } from './apiClient';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export interface SaveExpenseFormInput {
  category: string;
  description: string;
  amount: number;
  expenseDate?: string;
  paymentMethod: PaymentMethod;
  vendorName?: string;
  workId?: string;
  receiptReference?: string;
  notes?: string;
  idempotencyKey?: string;
  confirmDuplicate?: boolean;
  removeReceipt?: boolean;
  reason?: string;
  receiptFile?: File | null;
}

function buildExpenseFormData(input: SaveExpenseFormInput): FormData {
  const fd = new FormData();
  fd.append('category', input.category);
  fd.append('description', input.description);
  fd.append('amount', String(input.amount));
  if (input.expenseDate) fd.append('expenseDate', input.expenseDate);
  fd.append('paymentMethod', input.paymentMethod);
  if (input.vendorName !== undefined) fd.append('vendorName', input.vendorName);
  if (input.workId !== undefined) fd.append('workId', input.workId);
  if (input.receiptReference !== undefined) fd.append('receiptReference', input.receiptReference);
  if (input.notes !== undefined) fd.append('notes', input.notes);
  if (input.idempotencyKey) fd.append('idempotencyKey', input.idempotencyKey);
  if (input.confirmDuplicate) fd.append('confirmDuplicate', 'true');
  if (input.removeReceipt) fd.append('removeReceipt', 'true');
  if (input.reason) fd.append('reason', input.reason);
  if (input.receiptFile) fd.append('receipt', input.receiptFile);
  return fd;
}

export const expenseService = {
  async getSummary(year?: number): Promise<ExpenseSummary> {
    const query = year ? `?year=${encodeURIComponent(year)}` : '';
    const response = await apiRequest<ExpenseSummary>(`/api/expenses/summary${query}`, {
      method: 'GET',
    });
    return response.data;
  },

  async list(params: ListExpensesParams = {}): Promise<ListExpensesResponse> {
    const sp = new URLSearchParams();
    if (params.search?.trim()) sp.set('search', params.search.trim());
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.paymentMethod) sp.set('paymentMethod', params.paymentMethod);
    if (params.workId) sp.set('workId', params.workId);
    if (params.status) sp.set('status', params.status);
    if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
    if (params.dateTo) sp.set('dateTo', params.dateTo);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));

    const query = sp.toString();
    const response = await apiRequest<ListExpensesResponse>(
      `/api/expenses${query ? `?${query}` : ''}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async create(input: SaveExpenseFormInput): Promise<ExpenseDetailResponse> {
    const response = await apiRequest<ExpenseDetailResponse>('/api/expenses', {
      method: 'POST',
      body: buildExpenseFormData(input),
    });
    return response.data;
  },

  async getById(id: string): Promise<ExpenseDetailResponse> {
    const response = await apiRequest<ExpenseDetailResponse>(`/api/expenses/${id}`, {
      method: 'GET',
    });
    return response.data;
  },

  async update(id: string, input: SaveExpenseFormInput): Promise<ExpenseDetailResponse> {
    const response = await apiRequest<ExpenseDetailResponse>(`/api/expenses/${id}`, {
      method: 'PUT',
      body: buildExpenseFormData(input),
    });
    return response.data;
  },

  async archive(id: string, reason?: string): Promise<ExpenseDetailResponse> {
    const response = await apiRequest<ExpenseDetailResponse>(`/api/expenses/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    });
    return response.data;
  },

  async deletePermanent(id: string, force = false): Promise<{ id: string; expenseId: string }> {
    const response = await apiRequest<{ id: string; expenseId: string }>(
      `/api/expenses/${id}/permanent?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },

  async restore(id: string): Promise<ExpenseDetailResponse> {
    const response = await apiRequest<ExpenseDetailResponse>(`/api/expenses/${id}/restore`, {
      method: 'POST',
    });
    return response.data;
  },

  async getWorkSummary(workId: string): Promise<WorkExpenseSummaryResponse> {
    const response = await apiRequest<WorkExpenseSummaryResponse>(
      `/api/expenses/work/${workId}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async listCategories(includeInactive = true): Promise<ExpenseCategoryItem[]> {
    const query = includeInactive ? '?includeInactive=true' : '';
    const response = await apiRequest<{ items: ExpenseCategoryItem[] }>(
      `/api/expenses/categories${query}`,
      { method: 'GET' }
    );
    return response.data.items;
  },

  async createCategory(payload: {
    name: string;
    description?: string;
  }): Promise<ExpenseCategoryItem> {
    const response = await apiRequest<{ category: ExpenseCategoryItem }>(
      '/api/expenses/categories',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return response.data.category;
  },

  async updateCategory(
    categoryId: string,
    payload: { name?: string; description?: string; isActive?: boolean }
  ): Promise<ExpenseCategoryItem> {
    const response = await apiRequest<{ category: ExpenseCategoryItem }>(
      `/api/expenses/categories/${categoryId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return response.data.category;
  },

  async getReports(params: {
    type: ExpenseReportType;
    year?: number;
    dateFrom?: string;
    dateTo?: string;
    category?: string;
    paymentMethod?: 'all' | PaymentMethod;
  }): Promise<ExpenseReportResponse> {
    const sp = new URLSearchParams();
    sp.set('type', params.type);
    if (params.year) sp.set('year', String(params.year));
    if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
    if (params.dateTo) sp.set('dateTo', params.dateTo);
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.paymentMethod) sp.set('paymentMethod', params.paymentMethod);

    const response = await apiRequest<ExpenseReportResponse>(
      `/api/expenses/reports?${sp.toString()}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async fetchReceiptBlob(id: string, download = false): Promise<Blob> {
    const query = download ? '?download=1' : '';
    const response = await fetch(`${API_BASE_URL}/api/expenses/${id}/receipt${query}`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) {
      throw new ApiClientError('Failed to retrieve expense receipt', response.status);
    }
    return response.blob();
  },
};
