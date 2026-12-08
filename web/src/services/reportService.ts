import type { FinancialOverviewResponse, ReportDatePreset } from '../types/report.types';
import { apiRequest } from './apiClient';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export interface FinancialReportFilters {
  preset: ReportDatePreset;
  startDate?: string;
  endDate?: string;
  month?: string;
  year?: number;
}

function buildFilterSearchParams(filters: FinancialReportFilters): URLSearchParams {
  const search = new URLSearchParams();
  search.set('preset', filters.preset);
  if (filters.startDate) search.set('startDate', filters.startDate);
  if (filters.endDate) search.set('endDate', filters.endDate);
  if (filters.month) search.set('month', filters.month);
  if (filters.year) search.set('year', String(filters.year));
  return search;
}

async function triggerAuthenticatedDownload(url: string, fallbackName: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}${url}`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`Export download failed (${res.status})`);
  }

  const disposition = res.headers.get('content-disposition');
  const match = disposition?.match(/filename="([^"]+)"/i);
  const fileName = match?.[1] || fallbackName;

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(blobUrl);
}

export const reportService = {
  async getOverview(filters: FinancialReportFilters): Promise<FinancialOverviewResponse> {
    const qs = buildFilterSearchParams(filters).toString();
    const response = await apiRequest<FinancialOverviewResponse>(`/api/reports/overview?${qs}`, {
      method: 'GET',
    });
    return response.data;
  },

  exportMonthlyPdf(month: string): Promise<void> {
    return triggerAuthenticatedDownload(
      `/api/reports/export/monthly/pdf?month=${encodeURIComponent(month)}`,
      `financial-report-${month}.pdf`
    );
  },

  exportYearlyPdf(year: number): Promise<void> {
    return triggerAuthenticatedDownload(
      `/api/reports/export/yearly/pdf?year=${year}`,
      `yearly-financial-report-${year}.pdf`
    );
  },

  exportIncomeExcel(filters: FinancialReportFilters): Promise<void> {
    const qs = buildFilterSearchParams(filters).toString();
    return triggerAuthenticatedDownload(
      `/api/reports/export/income/excel?${qs}`,
      'income-report.xlsx'
    );
  },

  exportExpenseExcel(filters: FinancialReportFilters): Promise<void> {
    const qs = buildFilterSearchParams(filters).toString();
    return triggerAuthenticatedDownload(
      `/api/reports/export/expenses/excel?${qs}`,
      'expense-report.xlsx'
    );
  },

  exportSalaryExcel(filters: FinancialReportFilters): Promise<void> {
    const qs = buildFilterSearchParams(filters).toString();
    return triggerAuthenticatedDownload(
      `/api/reports/export/salaries/excel?${qs}`,
      'salary-report.xlsx'
    );
  },

  exportCustomerPendingExcel(): Promise<void> {
    return triggerAuthenticatedDownload(
      '/api/reports/export/customer-pending/excel',
      'customer-pending-report.xlsx'
    );
  },
};
