import type { EmployeeSummary, EmployeeWorkHistoryResponse } from './work.types';

export type AttendanceStatus =
  | 'present'
  | 'absent'
  | 'half_day'
  | 'paid_leave'
  | 'weekly_off'
  | 'leave';

export type SalaryPaymentType = 'salary' | 'partial' | 'advance';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
export type SalaryRecordStatus = 'generated' | 'partially_paid' | 'paid';

export interface EmployeeListItem extends EmployeeSummary {
  email?: string;
  address?: string;
  monthlySalary: number;
  dailyWage: number;
  joiningDate: string;
  notes?: string;
  assignedWorksCount?: number;
  completedWorksCount?: number;
  workedDaysThisMonth?: number;
  pendingSalary?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceAuditEntry {
  _id?: string;
  action: 'marked' | 'corrected';
  previousStatus?: AttendanceStatus;
  newStatus: AttendanceStatus;
  previousOvertimeHours?: number;
  newOvertimeHours: number;
  previousNotes?: string;
  newNotes?: string;
  reason?: string;
  performedBy?: { _id: string; name: string; email: string } | string;
  performedAt: string;
}

export interface AttendanceRecord {
  _id: string;
  employeeId:
    | string
    | {
        _id: string;
        employeeCode: string;
        name: string;
        phone: string;
        role: string;
        salaryType: 'monthly' | 'daily';
        isActive: boolean;
      };
  date: string;
  status: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  overtimeHours: number;
  notes?: string;
  markedBy?: { _id: string; name: string; email: string } | string;
  auditHistory: AttendanceAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceReportResponse {
  range: {
    startDate: string;
    endDate: string;
    label: string;
  };
  summary: {
    totalRecords: number;
    presentDays: number;
    absentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    weeklyOffDays: number;
    totalOvertimeHours: number;
    eligiblePaidDays: number;
    correctionsCount: number;
  };
  employeeBreakdown: Array<{
    employeeId: string;
    employeeCode: string;
    name: string;
    role: string;
    salaryType: 'monthly' | 'daily';
    isActive: boolean;
    presentDays: number;
    absentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    weeklyOffDays: number;
    overtimeHours: number;
    totalMarkedDays: number;
    correctedCount: number;
    effectiveWorkingDays: number;
    eligiblePaidDays: number;
    attendanceRate: number;
  }>;
  dailyBreakdown: Array<{
    date: string;
    present: number;
    absent: number;
    half_day: number;
    paid_leave: number;
    weekly_off: number;
    total: number;
  }>;
}

export interface SalaryRulesConfig {
  paidLeaveLimit: number;
  weeklyOffPaid: boolean;
  halfDayWeight: number;
  absentDeductionMode: 'prorata' | 'none';
  overtimeHourlyRate: number;
}

export interface SalaryAttendanceBreakdown {
  daysInMonth: number;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  weeklyOffDays: number;
  absentDays: number;
  unpaidLeaveDays: number;
  eligiblePaidDays: number;
  overtimeHours: number;
}

export interface SalaryRecordItem {
  _id: string;
  salaryId: string;
  employeeId:
    | string
    | {
        _id: string;
        employeeCode: string;
        name: string;
        phone: string;
        role: string;
        salaryType: 'monthly' | 'daily';
        isActive: boolean;
      };
  salaryMonth: string;
  salaryType: 'monthly' | 'daily';
  baseSalaryRate: number;
  rulesSnapshot: SalaryRulesConfig;
  attendanceBreakdown: SalaryAttendanceBreakdown;
  grossBaseSalary: number;
  overtimePay: number;
  bonusAdjustment: number;
  attendanceDeduction: number;
  penaltyDeduction: number;
  earnedSalary: number;
  paidAmount: number;
  pendingAmount: number;
  status: SalaryRecordStatus;
  adjustmentReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryPaymentItem {
  _id: string;
  paymentId: string;
  receiptNumber?: string;
  employeeId:
    | string
    | {
        _id: string;
        employeeCode: string;
        name: string;
        phone: string;
        role: string;
        salaryType: 'monthly' | 'daily';
      };
  salaryRecordId?:
    | string
    | {
        _id: string;
        salaryId: string;
        earnedSalary: number;
        paidAmount: number;
        pendingAmount: number;
        status: SalaryRecordStatus;
      };
  linkedExpenseId?:
    | string
    | {
        _id: string;
        expenseId: string;
        isArchived?: boolean;
        amount: number;
      };
  paymentMonth: string;
  paymentType: SalaryPaymentType;
  baseAmount: number;
  overtimeBonus: number;
  deductions: number;
  netAmount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionReference?: string;
  status: 'paid' | 'cancelled';
  cancellationReason?: string;
  cancelledAt?: string;
  notes?: string;
  createdAt: string;
}

export interface SalaryCalculationPreview {
  employee: {
    _id: string;
    employeeCode: string;
    name: string;
    phone: string;
    role: string;
    salaryType: 'monthly' | 'daily';
    baseSalaryRate: number;
  };
  salaryMonth: string;
  rulesSnapshot: SalaryRulesConfig;
  attendanceBreakdown: SalaryAttendanceBreakdown;
  grossBaseSalary: number;
  overtimePay: number;
  bonusAdjustment: number;
  attendanceDeduction: number;
  penaltyDeduction: number;
  earnedSalary: number;
  alreadyPaid: number;
  pendingAmount: number;
  existingRecord: SalaryRecordItem | null;
  existingPayments: Array<{
    _id: string;
    paymentId: string;
    receiptNumber?: string;
    paymentType: SalaryPaymentType;
    netAmount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
  }>;
}

export interface SalaryReceiptData {
  business: {
    name: string;
    phone: string;
    address: string;
  };
  payment: {
    _id: string;
    paymentId: string;
    receiptNumber: string;
    paymentType: SalaryPaymentType;
    paymentMonth: string;
    status: string;
    baseAmount: number;
    overtimeBonus: number;
    deductions: number;
    netAmount: number;
    paymentMethod: string;
    paymentDate: string;
    transactionReference?: string;
    notes?: string;
  };
  employee: {
    employeeCode: string;
    name: string;
    phone: string;
    role: string;
    salaryType: string;
  };
  financials: {
    earnedSalary: number;
    previousPayments: number;
    currentPayment: number;
    remainingBalance: number;
  };
}

export interface SalaryReportsResponse {
  filter: {
    year: number;
    month: string | null;
    employeeId: string | null;
  };
  summary: {
    totalEarned: number;
    totalPaid: number;
    totalAdvances: number;
    totalOutstanding: number;
    cancelledCount: number;
    generatedRecordsCount: number;
    paidTransactionsCount: number;
  };
  monthlyBreakdown: Array<{
    month: string;
    earned: number;
    paid: number;
    advances: number;
    pending: number;
    paymentCount: number;
  }>;
  yearlyBreakdown: Array<{
    year: number;
    earned: number;
    paid: number;
    advances: number;
    pending: number;
    paymentCount: number;
  }>;
  employeeBreakdown: Array<{
    employeeId: string;
    employeeCode: string;
    name: string;
    role: string;
    salaryType: 'monthly' | 'daily';
    baseSalaryRate: number;
    isActive: boolean;
    totalEarned: number;
    totalPaid: number;
    totalAdvances: number;
    outstandingSalary: number;
    recordsCount: number;
    paymentsCount: number;
  }>;
  advanceReport: {
    totalAdvances: number;
    count: number;
    items: SalaryPaymentItem[];
  };
}

export interface EmployeeProfileResponse {
  employee: EmployeeListItem;
  workSummary: {
    totalWorks: number;
    completedWorks: number;
    currentlyAssignedWorks: number;
  };
  works: EmployeeWorkHistoryResponse['works'];
  attendanceSummary: {
    totalRecords: number;
    presentDays: number;
    halfDays: number;
    paidLeaveDays: number;
    weeklyOffDays: number;
    absentDays: number;
    totalWorkingDays: number;
    eligiblePaidDays: number;
    totalOvertimeHours: number;
  };
  attendanceHistory: AttendanceRecord[];
  salarySummary: {
    totalEarnedSalary: number;
    totalPaidSalary: number;
    totalAdvancesPaid: number;
    pendingSalary: number;
    generatedRecordsCount: number;
    paymentsCount: number;
  };
  salaryRecords: SalaryRecordItem[];
  paymentHistory: SalaryPaymentItem[];
}
