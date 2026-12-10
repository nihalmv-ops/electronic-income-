export interface DashboardStats {
  todayIncome: number;
  todayExpenses: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySalariesPaid: number;
  monthlyNetProfit: number;
  yearlyIncome: number;
  yearlyExpenses: number;
  yearlySalariesPaid: number;
  pendingCustomerPayments: number;
  pendingCustomerWorksCount: number;
  employeeSalaryPending: number;
  pendingSalaryEmployeesCount: number;
  totalCompletedWorks: number;
  totalWorks: number;
  netProfit: number;
}

export interface MonthlyChartPoint {
  month: number;
  monthLabel: string;
  income: number;
  expenses: number;
  salariesPaid: number;
  totalExpensesWithSalaries: number;
  profit: number;
}

export interface YearlyChartPoint {
  year: number;
  income: number;
  expenses: number;
  salariesPaid: number;
  totalExpensesWithSalaries: number;
  profit: number;
}

export interface RecentCustomerItem {
  _id: string;
  name: string;
  phone: string;
  address: string;
  createdAt: string;
}

export interface RecentWorkItem {
  _id: string;
  workNumber: string;
  title: string;
  status: 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' | 'pending';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  customerName: string;
  createdAt: string;
}

export interface RecentPaymentItem {
  _id: string;
  receiptNumber: string;
  amount: number;
  paymentMethod: string;
  paymentDate: string;
  category: string;
  customerName: string;
  workNumber?: string;
  createdAt: string;
}

export interface RecentExpenseItem {
  _id: string;
  title: string;
  category: string;
  amount: number;
  paymentMethod: string;
  vendorName?: string;
  expenseDate: string;
  createdAt: string;
}

export interface DashboardSummary {
  selectedYear: number;
  currentMonth: string;
  stats: DashboardStats;
  charts: {
    monthly: MonthlyChartPoint[];
    yearly: YearlyChartPoint[];
  };
  recentActivity: {
    customers: RecentCustomerItem[];
    works: RecentWorkItem[];
    payments: RecentPaymentItem[];
    expenses: RecentExpenseItem[];
  };
}
