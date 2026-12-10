import type { PaginationMeta } from './customer.types';

export type WorkServiceType =
  | 'wiring'
  | 'appliance_repair'
  | 'panel_upgrade'
  | 'lighting'
  | 'maintenance'
  | 'emergency'
  | 'installation'
  | 'other';

export type WorkStatus =
  | 'new'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'pending';

export type WorkPriority = 'low' | 'medium' | 'high' | 'urgent';
export type WorkPaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface EmployeeSummary {
  _id: string;
  employeeCode: string;
  name: string;
  phone: string;
  role: 'electrician' | 'senior_electrician' | 'helper' | 'technician';
  salaryType: 'monthly' | 'daily';
  baseSalary: number;
  isActive: boolean;
}

export interface WorkMaterialItem {
  _id?: string;
  name: string;
  quantity: number;
  unitCost: number;
  totalCost?: number;
  customerCharge: number;
}

export interface WorkEmployeeAssignmentEntry {
  _id?: string;
  employeeId:
    | {
        _id: string;
        employeeCode: string;
        name: string;
        phone?: string;
        role: string;
      }
    | string;
  assignedAt: string;
  unassignedAt?: string;
  isActive: boolean;
  notes?: string;
}

export interface WorkPopulatedCustomer {
  _id: string;
  customerId: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  address?: string;
  location?: string;
}

export interface WorkProfitSummary {
  totalCustomerBill: number;
  cashReceived: number;
  outstandingBalance: number;
  workEstimatedMaterialCost: number;
  linkedMaterialExpenses: number;
  linkedOtherExpenses: number;
  effectiveMaterialCost: number;
  reconciledDirectCost: number;
  materialProfit: number;
  serviceAndOtherRevenue: number;
  billedProfit: number;
  billedMarginPercent: number;
  realizedProfit: number;
  estimatedStaffCost: number;
  netProfitAfterStaff: number;
  realizedProfitAfterStaff: number;
  doubleCountingPrevented: boolean;
}

export interface WorkRecord {
  _id: string;
  workNumber: string;
  customerId: WorkPopulatedCustomer;
  assignedEmployeeIds: Array<{
    _id: string;
    employeeCode: string;
    name: string;
    phone?: string;
    role: string;
  }>;
  assignmentHistory: WorkEmployeeAssignmentEntry[];
  title: string;
  description?: string;
  serviceType: WorkServiceType;
  locationAddress: string;
  status: WorkStatus;
  priority: WorkPriority;
  registrationDate: string;
  scheduledDate?: string;
  actualStartDate?: string;
  completedDate?: string;
  workingDays: number;
  materials: WorkMaterialItem[];
  materialCost: number;
  materialCustomerCharge: number;
  laborCharge: number;
  otherCharges: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  paymentStatus: WorkPaymentStatus;
  profitSummary?: WorkProfitSummary;
  notes?: string;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface WorkPaymentRecord {
  _id: string;
  receiptNumber: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  category: string;
  transactionReference?: string;
  notes?: string;
  createdAt: string;
}

export interface WorkDetailResponse {
  work: WorkRecord;
  payments: WorkPaymentRecord[];
}

export interface ListWorksParams {
  search?: string;
  status?: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'all';
  customerId?: string;
  employeeId?: string;
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  dateField?: 'scheduled' | 'registration' | 'completed';
  pendingPaymentsOnly?: boolean;
  completedOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface ListWorksResponse {
  items: WorkRecord[];
  pagination: PaginationMeta;
  summary: {
    all: number;
    new: number;
    assigned: number;
    in_progress: number;
    completed: number;
    cancelled: number;
    pendingPaymentsCount: number;
    completedProfitSummary?: {
      completedCount: number;
      totalBilled: number;
      totalReceived: number;
      totalDirectCost: number;
      totalBilledProfit: number;
      totalRealizedProfit: number;
    };
  };
}

export interface SaveWorkPayload {
  customerId: string;
  title: string;
  description?: string;
  serviceType: WorkServiceType;
  locationAddress: string;
  priority: WorkPriority;
  status?: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  scheduledDate?: string;
  actualStartDate?: string;
  completedDate?: string;
  workingDays?: number;
  assignedEmployeeIds: string[];
  materials: Array<{
    name: string;
    quantity: number;
    unitCost: number;
    customerCharge: number;
  }>;
  materialCost: number;
  materialCustomerCharge: number;
  laborCharge: number;
  otherCharges: number;
  discount: number;
  notes?: string;
}

export interface EmployeeWorkHistoryResponse {
  employee: EmployeeSummary;
  works: Array<{
    _id: string;
    workNumber: string;
    title: string;
    status: WorkStatus;
    priority: WorkPriority;
    serviceType: WorkServiceType;
    registrationDate: string;
    scheduledDate?: string;
    actualStartDate?: string;
    completedDate?: string;
    workingDays: number;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    paymentStatus: WorkPaymentStatus;
    customerId?: {
      _id: string;
      customerId: string;
      name: string;
      phone: string;
      location?: string;
    };
    isCurrentlyAssigned: boolean;
    employeeAssignments: Array<{
      assignedAt: string;
      unassignedAt?: string;
      isActive: boolean;
      notes?: string;
    }>;
  }>;
}
