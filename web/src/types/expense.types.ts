import type { PaginationMeta } from './customer.types';
import type { PaymentMethod } from './income.types';

export interface ExpenseCategoryItem {
  _id: string;
  slug: string;
  name: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseReceiptAttachment {
  fileName: string;
  originalName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  sizeBytes: number;
  uploadedAt: string;
}

export interface ExpenseAuditEntry {
  _id?: string;
  action: 'created' | 'updated' | 'archived' | 'restored' | 'receipt_uploaded' | 'receipt_removed';
  previousAmount?: number;
  newAmount?: number;
  previousCategory?: string;
  newCategory?: string;
  reason?: string;
  performedBy?: {
    _id: string;
    name: string;
    email: string;
  };
  performedAt: string;
}

export interface ExpenseRecord {
  _id: string;
  expenseId: string;
  title: string;
  description: string;
  category: string;
  categoryId?: string;
  categoryName: string;
  amount: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  vendorName?: string;
  workId?: {
    _id: string;
    workNumber: string;
    title: string;
    locationAddress?: string;
    materialCost?: number;
    totalAmount?: number;
    status?: string;
  } | null;
  receiptReference?: string;
  receiptAttachment?: ExpenseReceiptAttachment;
  isArchived: boolean;
  archivedAt?: string;
  notes?: string;
  auditHistory?: ExpenseAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseSummary {
  selectedYear: number;
  todayExpenses: number;
  weeklyExpenses: number;
  monthlyExpenses: number;
  yearlyExpenses: number;
  totalExpenses: number;
  totalCount: number;
  categoriesBreakdown: Array<{
    category: string;
    name: string;
    total: number;
    count: number;
  }>;
  categories: ExpenseCategoryItem[];
  recentExpenses: ExpenseRecord[];
}

export interface ListExpensesParams {
  search?: string;
  category?: string;
  paymentMethod?: 'all' | PaymentMethod;
  workId?: string;
  status?: 'active' | 'archived' | 'all';
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface ListExpensesResponse {
  items: ExpenseRecord[];
  pagination: PaginationMeta;
  counts: {
    active: number;
    archived: number;
    all: number;
  };
}

export interface ExpenseDetailResponse {
  expense: ExpenseRecord;
  materialAccountingWarning?: string;
}

export interface WorkExpenseSummaryResponse {
  work: {
    _id: string;
    workNumber: string;
    title: string;
    status: string;
    materialCost: number;
    totalAmount: number;
  };
  summary: {
    workEstimatedMaterialCost: number;
    linkedMaterialExpenses: number;
    linkedOtherExpenses: number;
    totalLinkedExpenses: number;
    effectiveMaterialCost: number;
    netJobExpenseCost: number;
    estimatedGrossMargin: number;
    doubleCountingPrevented: boolean;
  };
  items: ExpenseRecord[];
}

export type ExpenseReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'category'
  | 'custom';

export interface ExpenseReportRow {
  period: string;
  label: string;
  count: number;
  totalAmount: number;
  cash: number;
  upi: number;
  bankTransfer: number;
}

export interface ExpenseReportResponse {
  type: ExpenseReportType;
  selectedYear: number;
  rangeStart: string;
  rangeEnd: string;
  rows: ExpenseReportRow[];
  totals: {
    totalTransactions: number;
    totalAmount: number;
    cashTotal: number;
    upiTotal: number;
    bankTransferTotal: number;
  };
}
