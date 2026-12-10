import type {
  CorrectPaymentPayload,
  CreatePaymentPayload,
  IncomeDetailResponse,
  IncomeReportResponse,
  IncomeReportType,
  IncomeSummary,
  ListIncomeParams,
  ListIncomeResponse,
  PaymentMethod,
  PrintableReceiptData,
  RefundPaymentPayload,
} from '../types/income.types';
import { ApiClientError, apiRequest } from './apiClient';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export const incomeService = {
  async getSummary(year?: number): Promise<IncomeSummary> {
    const query = year ? `?year=${encodeURIComponent(year)}` : '';
    const response = await apiRequest<IncomeSummary>(`/api/income/summary${query}`, {
      method: 'GET',
    });
    return response.data;
  },

  async list(params: ListIncomeParams = {}): Promise<ListIncomeResponse> {
    const sp = new URLSearchParams();
    if (params.search?.trim()) sp.set('search', params.search.trim());
    if (params.customerId) sp.set('customerId', params.customerId);
    if (params.workId) sp.set('workId', params.workId);
    if (params.paymentMethod) sp.set('paymentMethod', params.paymentMethod);
    if (params.entryType) sp.set('entryType', params.entryType);
    if (params.status) sp.set('status', params.status);
    if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
    if (params.dateTo) sp.set('dateTo', params.dateTo);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));

    const query = sp.toString();
    const response = await apiRequest<ListIncomeResponse>(
      `/api/income${query ? `?${query}` : ''}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async create(payload: CreatePaymentPayload): Promise<IncomeDetailResponse> {
    const response = await apiRequest<IncomeDetailResponse>('/api/income', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async getById(id: string): Promise<IncomeDetailResponse> {
    const response = await apiRequest<IncomeDetailResponse>(`/api/income/${id}`, {
      method: 'GET',
    });
    return response.data;
  },

  async correct(id: string, payload: CorrectPaymentPayload): Promise<IncomeDetailResponse> {
    const response = await apiRequest<IncomeDetailResponse>(`/api/income/${id}/correct`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async refund(id: string, payload: RefundPaymentPayload): Promise<unknown> {
    const response = await apiRequest<unknown>(`/api/income/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async getReports(params: {
    type: IncomeReportType;
    year?: number;
    dateFrom?: string;
    dateTo?: string;
    paymentMethod?: 'all' | PaymentMethod;
  }): Promise<IncomeReportResponse> {
    const sp = new URLSearchParams();
    sp.set('type', params.type);
    if (params.year) sp.set('year', String(params.year));
    if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
    if (params.dateTo) sp.set('dateTo', params.dateTo);
    if (params.paymentMethod) sp.set('paymentMethod', params.paymentMethod);

    const response = await apiRequest<IncomeReportResponse>(
      `/api/income/reports?${sp.toString()}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async getReceipt(id: string): Promise<PrintableReceiptData> {
    const response = await apiRequest<PrintableReceiptData>(`/api/income/${id}/receipt`, {
      method: 'GET',
    });
    return response.data;
  },

  async fetchReceiptPdfBlob(id: string): Promise<Blob> {
    const response = await fetch(`${API_BASE_URL}/api/income/${id}/receipt/pdf`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!response.ok) {
      throw new ApiClientError('Failed to generate PDF receipt', response.status);
    }
    return response.blob();
  },

  async deletePermanent(
    id: string,
    force = false
  ): Promise<{ id: string; paymentId: string; receiptNumber: string }> {
    const response = await apiRequest<{ id: string; paymentId: string; receiptNumber: string }>(
      `/api/income/${id}/permanent?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },
};
