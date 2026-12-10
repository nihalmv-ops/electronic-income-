import type {
  PaymentMethod,
  SalaryCalculationPreview,
  SalaryPaymentItem,
  SalaryPaymentType,
  SalaryReceiptData,
  SalaryRecordItem,
  SalaryReportsResponse,
  SalaryRulesConfig,
} from '../types/payroll.types';
import { apiRequest } from './apiClient';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export const salaryService = {
  async calculate(payload: {
    employeeId: string;
    salaryMonth: string;
    bonusAdjustment?: number;
    penaltyDeduction?: number;
    rules?: SalaryRulesConfig;
  }): Promise<SalaryCalculationPreview> {
    const response = await apiRequest<{ calculation: SalaryCalculationPreview }>(
      '/api/salaries/calculate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return response.data.calculation;
  },

  async generate(payload: {
    employeeId: string;
    salaryMonth: string;
    bonusAdjustment?: number;
    penaltyDeduction?: number;
    adjustmentReason?: string;
    notes?: string;
    rules?: SalaryRulesConfig;
  }): Promise<SalaryRecordItem> {
    const response = await apiRequest<{ salaryRecord: SalaryRecordItem }>(
      '/api/salaries/generate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return response.data.salaryRecord;
  },

  async adjustRecord(
    recordId: string,
    payload: {
      bonusAdjustment?: number;
      penaltyDeduction?: number;
      reason: string;
      notes?: string;
    }
  ): Promise<SalaryRecordItem> {
    const response = await apiRequest<{ salaryRecord: SalaryRecordItem }>(
      `/api/salaries/${recordId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return response.data.salaryRecord;
  },

  async listRecords(params: {
    month?: string;
    year?: number;
    employeeId?: string;
    status?: string;
  }) {
    const search = new URLSearchParams();
    if (params.month) search.set('month', params.month);
    if (params.year) search.set('year', String(params.year));
    if (params.employeeId) search.set('employeeId', params.employeeId);
    if (params.status && params.status !== 'all') search.set('status', params.status);

    const response = await apiRequest<{
      summary: { count: number; totalEarned: number; totalPaid: number; totalPending: number };
      items: SalaryRecordItem[];
    }>(`/api/salaries?${search.toString()}`, { method: 'GET' });
    return response.data;
  },

  async recordPayment(payload: {
    employeeId: string;
    salaryRecordId?: string;
    paymentMonth: string;
    paymentType: SalaryPaymentType;
    baseAmount: number;
    overtimeBonus?: number;
    deductions?: number;
    paymentDate?: string;
    paymentMethod: PaymentMethod;
    transactionReference?: string;
    idempotencyKey?: string;
    notes?: string;
  }) {
    const response = await apiRequest<{
      payment: SalaryPaymentItem;
      duplicatePrevented: boolean;
    }>('/api/salaries/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data;
  },

  async cancelPayment(paymentId: string, reason: string): Promise<SalaryPaymentItem> {
    const response = await apiRequest<{ payment: SalaryPaymentItem }>(
      `/api/salaries/payments/${paymentId}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
    return response.data.payment;
  },

  async listPayments(params: {
    month?: string;
    year?: number;
    employeeId?: string;
    paymentType?: string;
    status?: string;
  }) {
    const search = new URLSearchParams();
    if (params.month) search.set('month', params.month);
    if (params.year) search.set('year', String(params.year));
    if (params.employeeId) search.set('employeeId', params.employeeId);
    if (params.paymentType && params.paymentType !== 'all') {
      search.set('paymentType', params.paymentType);
    }
    if (params.status && params.status !== 'all') search.set('status', params.status);

    const response = await apiRequest<{
      summary: {
        totalPaid: number;
        totalAdvances: number;
        paidCount: number;
        cancelledCount: number;
      };
      items: SalaryPaymentItem[];
    }>(`/api/salaries/payments?${search.toString()}`, { method: 'GET' });
    return response.data;
  },

  async getReceipt(paymentId: string): Promise<SalaryReceiptData> {
    const response = await apiRequest<{ receipt: SalaryReceiptData }>(
      `/api/salaries/payments/${paymentId}/receipt`,
      { method: 'GET' }
    );
    return response.data.receipt;
  },

  async downloadReceiptPdf(paymentId: string, fileName?: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/api/salaries/payments/${paymentId}/receipt/pdf`, {
      method: 'GET',
      credentials: 'include',
    });

    if (!res.ok) {
      throw new Error(`Failed to download salary receipt PDF (${res.status})`);
    }

    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName || `salary-receipt-${paymentId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  },

  async getReports(params: {
    year?: number;
    month?: string;
    employeeId?: string;
  }): Promise<SalaryReportsResponse> {
    const search = new URLSearchParams();
    if (params.year) search.set('year', String(params.year));
    if (params.month) search.set('month', params.month);
    if (params.employeeId) search.set('employeeId', params.employeeId);

    const response = await apiRequest<SalaryReportsResponse>(
      `/api/salaries/reports?${search.toString()}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async deleteRecord(recordId: string, force = false): Promise<{ id: string; salaryId: string }> {
    const response = await apiRequest<{ id: string; salaryId: string }>(
      `/api/salaries/${recordId}?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },

  async deletePayment(paymentId: string, force = false): Promise<{ id: string; paymentId: string }> {
    const response = await apiRequest<{ id: string; paymentId: string }>(
      `/api/salaries/payments/${paymentId}?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },
};
