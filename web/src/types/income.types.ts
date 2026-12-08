import type { PaginationMeta } from './customer.types';

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
export type IncomeCategory = 'service_payment' | 'advance' | 'material_reimbursement' | 'other';
export type IncomeEntryType = 'payment' | 'refund' | 'correction';
export type IncomeStatus = 'completed' | 'partially_refunded' | 'refunded';

export interface IncomeSummary {
  selectedYear: number;
  todayIncome: number;
  weeklyIncome: number;
  monthlyIncome: number;
  yearlyIncome: number;
  totalReceivedPayments: number;
  paymentCount: number;
  pendingCustomerPayments: number;
  pendingCustomerWorksCount: number;
  cashIncome: number;
  upiIncome: number;
  bankTransferIncome: number;
}

export interface IncomeAuditEntry {
  _id?: string;
  action: 'created' | 'corrected' | 'refunded';
  previousAmount?: number;
  newAmount?: number;
  previousMethod?: PaymentMethod;
  newMethod?: PaymentMethod;
  reason?: string;
  performedBy?: {
    _id: string;
    name: string;
    email: string;
  };
  performedAt: string;
}

export interface IncomeRecord {
  _id: string;
  paymentId: string;
  receiptNumber: string;
  entryType: IncomeEntryType;
  status: IncomeStatus;
  amount: number;
  signedAmount: number;
  refundedAmount: number;
  parentPaymentId?: {
    _id: string;
    paymentId: string;
    receiptNumber: string;
    amount: number;
    paymentDate: string;
  } | null;
  customerId?: {
    _id: string;
    customerId: string;
    name: string;
    phone: string;
    address?: string;
    location?: string;
  } | null;
  workId?: {
    _id: string;
    workNumber: string;
    title: string;
    locationAddress?: string;
    totalAmount: number;
    paidAmount: number;
    paymentStatus: 'unpaid' | 'partial' | 'paid';
    status?: string;
  } | null;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  category: IncomeCategory;
  transactionReference?: string;
  isOverpaymentAuthorized?: boolean;
  overpaymentReason?: string;
  workTotalBillSnapshot?: number;
  previousPaymentsSnapshot?: number;
  remainingBalanceSnapshot?: number;
  notes?: string;
  auditHistory?: IncomeAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ListIncomeParams {
  search?: string;
  customerId?: string;
  workId?: string;
  paymentMethod?: 'all' | PaymentMethod;
  entryType?: 'all' | IncomeEntryType;
  status?: 'all' | IncomeStatus;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface ListIncomeResponse {
  items: IncomeRecord[];
  pagination: PaginationMeta;
}

export interface IncomeDetailResponse {
  payment: IncomeRecord;
  refunds: Array<{
    _id: string;
    paymentId: string;
    receiptNumber: string;
    amount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    notes?: string;
    createdAt: string;
  }>;
}

export interface CreatePaymentPayload {
  customerId: string;
  workId?: string;
  amount: number;
  paymentDate?: string;
  paymentMethod: PaymentMethod;
  category?: IncomeCategory;
  transactionReference?: string;
  idempotencyKey?: string;
  allowOverpayment?: boolean;
  overpaymentReason?: string;
  notes?: string;
}

export interface CorrectPaymentPayload {
  amount?: number;
  paymentMethod?: PaymentMethod;
  paymentDate?: string;
  transactionReference?: string;
  notes?: string;
  allowOverpayment?: boolean;
  reason: string;
}

export interface RefundPaymentPayload {
  amount: number;
  paymentMethod?: PaymentMethod;
  refundDate?: string;
  transactionReference?: string;
  reason: string;
}

export type IncomeReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom'
  | 'payment_method';

export interface IncomeReportRow {
  period: string;
  label: string;
  count: number;
  grossReceived: number;
  refunds: number;
  netIncome: number;
  cash: number;
  upi: number;
  bankTransfer: number;
}

export interface IncomeReportResponse {
  type: IncomeReportType;
  selectedYear: number;
  rangeStart: string;
  rangeEnd: string;
  rows: IncomeReportRow[];
  totals: {
    totalTransactions: number;
    grossReceived: number;
    totalRefunds: number;
    netIncome: number;
    cashTotal: number;
    upiTotal: number;
    bankTransferTotal: number;
  };
}

export interface PrintableReceiptData {
  business: {
    name: string;
    phone: string;
    address: string;
  };
  payment: {
    _id: string;
    paymentId: string;
    receiptNumber: string;
    entryType: string;
    status: string;
    amount: number;
    signedAmount: number;
    refundedAmount: number;
    paymentMethod: string;
    category: string;
    paymentDate: string;
    transactionReference?: string;
    notes?: string;
  };
  customer: {
    customerId: string;
    name: string;
    phone: string;
    address: string;
    location?: string;
  } | null;
  work: {
    workNumber: string;
    title: string;
    locationAddress: string;
    status: string;
    paymentStatus: string;
  } | null;
  financials: {
    totalBill: number;
    previousPayments: number;
    currentPayment: number;
    remainingBalance: number;
  };
}
