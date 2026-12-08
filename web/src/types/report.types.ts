export type ReportDatePreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'previous_year'
  | 'custom';

export interface CustomerPendingReportItem {
  customerId: string;
  customerCode: string;
  name: string;
  phone: string;
  location: string;
  worksCount: number;
  totalBill: number;
  totalPaymentsReceived: number;
  pendingAmount: number;
}

export interface EmployeeSalaryReportItem {
  employeeId: string;
  employeeCode: string;
  name: string;
  role: string;
  salaryType: 'monthly' | 'daily';
  isActive: boolean;
  salaryEarned: number;
  salaryPaid: number;
  advancePayments: number;
  pendingSalary: number;
}

export interface FinancialOverviewResponse {
  timezone: string;
  filter: {
    preset: ReportDatePreset;
    label: string;
    startDate: string;
    endDate: string;
    month: string;
    year: number;
  };
  dashboard: {
    totalIncomeReceived: number;
    totalRefunds: number;
    totalBusinessExpenses: number;
    employeeSalaryExpenses: number;
    totalExpenses: number;
    netProfit: number;
    pendingCustomerPayments: number;
    pendingEmployeeSalaries: number;
    totalRepairJobs: number;
    completedRepairJobs: number;
  };
  monthlyReport: {
    month: string;
    profitAndLoss: {
      income: number;
      operatingExpenses: number;
      salaryExpenses: number;
      totalExpenses: number;
      netProfit: number;
      profitMarginPercent: number;
    };
    incomeItems: Array<{
      _id: string;
      receiptNumber: string;
      paymentId: string;
      entryType: string;
      amount: number;
      signedAmount: number;
      paymentMethod: string;
      paymentDate: string;
      customerId?: { customerId: string; name: string; phone: string } | null;
      workId?: { workNumber: string; title: string } | null;
    }>;
    expenseItems: Array<{
      _id: string;
      expenseId: string;
      title: string;
      categoryName: string;
      amount: number;
      paymentMethod: string;
      expenseDate: string;
      workId?: { workNumber: string; title: string } | null;
    }>;
    salaryPayments: Array<{
      _id: string;
      paymentId: string;
      receiptNumber?: string;
      paymentType: string;
      paymentMonth: string;
      netAmount: number;
      paymentDate: string;
      paymentMethod: string;
      employeeId?: { employeeCode: string; name: string; role: string } | null;
    }>;
    customerPayments: Array<{
      customerId: string;
      customerCode: string;
      name: string;
      phone: string;
      amount: number;
      count: number;
    }>;
    dailyBreakdown: Array<{
      day: number;
      date: string;
      income: number;
      operatingExpenses: number;
      salaryExpenses: number;
      totalExpenses: number;
      profit: number;
    }>;
  };
  yearlyReport: {
    year: number;
    profitAndLoss: {
      income: number;
      operatingExpenses: number;
      salaryExpenses: number;
      totalExpenses: number;
      netProfit: number;
      profitMarginPercent: number;
    };
    monthlyBreakdown: Array<{
      month: number;
      monthKey: string;
      label: string;
      income: number;
      operatingExpenses: number;
      salaryExpenses: number;
      totalExpenses: number;
      profit: number;
    }>;
    yearlyComparison: Array<{
      year: number;
      income: number;
      operatingExpenses: number;
      salaryExpenses: number;
      totalExpenses: number;
      netProfit: number;
      repairJobsCount: number;
    }>;
  };
  charts: {
    monthlyIncomeVsExpenses: Array<{
      month: number;
      monthKey: string;
      label: string;
      income: number;
      operatingExpenses: number;
      salaryExpenses: number;
      totalExpenses: number;
      profit: number;
    }>;
    yearlyIncomeVsExpenses: Array<{
      year: number;
      income: number;
      totalExpenses: number;
      netProfit: number;
    }>;
    monthlyProfitChart: Array<{
      month: number;
      label: string;
      profit: number;
    }>;
    expenseCategoryBreakdown: Array<{
      category: string;
      categoryName: string;
      amount: number;
      count: number;
      percentage: number;
    }>;
    paymentMethodBreakdown: Array<{
      paymentMethod: string;
      amount: number;
      count: number;
      percentage: number;
    }>;
  };
  customerPendingReport: {
    totalBilled: number;
    totalReceived: number;
    totalPending: number;
    customersCount: number;
    items: CustomerPendingReportItem[];
  };
  employeeSalaryReport: {
    totalEarned: number;
    totalPaid: number;
    totalAdvances: number;
    totalPending: number;
    items: EmployeeSalaryReportItem[];
  };
}
