import type { FinancialOverviewResponse, ReportDatePreset } from '../types/report.types';
import { downloadAndShareFile } from '../utils/fileDownload';
import { apiRequest } from './apiClient';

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

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const reportService = {
  async getOverview(filters: FinancialReportFilters): Promise<FinancialOverviewResponse> {
    const qs = buildFilterSearchParams(filters).toString();
    const response = await apiRequest<FinancialOverviewResponse>(`/api/reports/overview?${qs}`, {
      method: 'GET',
    });
    return response.data;
  },

  exportMonthlyPdf(month: string): Promise<string> {
    return downloadAndShareFile(
      `/api/reports/export/monthly/pdf?month=${encodeURIComponent(month)}`,
      `financial-report-${month}.pdf`,
      'application/pdf'
    );
  },

  exportYearlyPdf(year: number): Promise<string> {
    return downloadAndShareFile(
      `/api/reports/export/yearly/pdf?year=${year}`,
      `yearly-financial-report-${year}.pdf`,
      'application/pdf'
    );
  },

  exportIncomeExcel(filters: FinancialReportFilters): Promise<string> {
    const qs = buildFilterSearchParams(filters).toString();
    return downloadAndShareFile(
      `/api/reports/export/income/excel?${qs}`,
      'income-report.xlsx',
      XLSX_MIME
    );
  },

  exportExpenseExcel(filters: FinancialReportFilters): Promise<string> {
    const qs = buildFilterSearchParams(filters).toString();
    return downloadAndShareFile(
      `/api/reports/export/expenses/excel?${qs}`,
      'expense-report.xlsx',
      XLSX_MIME
    );
  },

  exportSalaryExcel(filters: FinancialReportFilters): Promise<string> {
    const qs = buildFilterSearchParams(filters).toString();
    return downloadAndShareFile(
      `/api/reports/export/salaries/excel?${qs}`,
      'salary-report.xlsx',
      XLSX_MIME
    );
  },

  exportCustomerPendingExcel(): Promise<string> {
    return downloadAndShareFile(
      '/api/reports/export/customer-pending/excel',
      'customer-pending-report.xlsx',
      XLSX_MIME
    );
  },
};
