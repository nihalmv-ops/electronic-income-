export interface CustomerRecord {
  _id: string;
  customerId: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  address: string;
  location: string;
  notes?: string;
  registrationDate: string;
  isActive: boolean;
  isArchived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerListItem extends CustomerRecord {
  totalWorks: number;
  totalBilled: number;
  totalPaid: number;
  pendingPayment: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export type CustomerStatusFilter = 'active' | 'archived' | 'all';

export interface ListCustomersParams {
  search?: string;
  location?: string;
  pendingOnly?: boolean;
  status?: CustomerStatusFilter;
  page?: number;
  limit?: number;
}

export interface ListCustomersResponse {
  items: CustomerListItem[];
  pagination: PaginationMeta;
  filters: {
    locations: string[];
    counts: {
      active: number;
      archived: number;
      all: number;
    };
    totals?: {
      totalBilled: number;
      totalPaid: number;
      totalPending: number;
    };
  };
}

export interface CreateCustomerPayload {
  name: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  address: string;
  location: string;
  notes?: string;
}

export interface UpdateCustomerPayload extends Partial<CreateCustomerPayload> {
  isArchived?: boolean;
}

export interface CustomerProfileSummary {
  totalWorks: number;
  completedWorks: number;
  pendingWorks: number;
  cancelledWorks: number;
  totalBilledAmount: number;
  totalAmountReceived: number;
  outstandingBalance: number;
  paymentCount: number;
}

export interface CustomerProfileResponse {
  customer: CustomerRecord;
  summary: CustomerProfileSummary;
}

export interface CustomerWorkItem {
  _id: string;
  workNumber: string;
  title: string;
  description?: string;
  serviceType: string;
  locationAddress: string;
  status: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'pending';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  laborCharge: number;
  materialCost: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  scheduledDate?: string;
  completedDate?: string;
  assignedEmployeeIds?: Array<{
    _id: string;
    name: string;
    employeeCode: string;
    role: string;
  }>;
  createdAt: string;
}

export interface CustomerPaymentItem {
  _id: string;
  receiptNumber: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  category: string;
  transactionReference?: string;
  notes?: string;
  workId?: {
    _id: string;
    workNumber: string;
    title: string;
    status: string;
  } | null;
  createdAt: string;
}

export interface PaginatedListResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}
