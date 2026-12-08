import {
  Attendance,
  Customer,
  Employee,
  Expense,
  Income,
  SalaryPayment,
  SalaryRecord,
  Work,
} from '../models';
import { roundCurrency } from '../utils/money';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function getLocalUtcOffsetString(referenceDate: Date): string {
  const offsetMinutes = referenceDate.getTimezoneOffset();
  const sign = offsetMinutes <= 0 ? '+' : '-';
  const absMinutes = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absMinutes / 60)).padStart(2, '0');
  const minutes = String(absMinutes % 60).padStart(2, '0');
  return `${sign}${hours}:${minutes}`;
}

export interface DashboardSummaryResult {
  selectedYear: number;
  currentMonth: string;
  stats: {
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
  };
  charts: {
    monthly: Array<{
      month: number;
      monthLabel: string;
      income: number;
      expenses: number;
      salariesPaid: number;
      totalExpensesWithSalaries: number;
      profit: number;
    }>;
    yearly: Array<{
      year: number;
      income: number;
      expenses: number;
      salariesPaid: number;
      totalExpensesWithSalaries: number;
      profit: number;
    }>;
  };
  recentActivity: {
    customers: Array<{
      _id: string;
      name: string;
      phone: string;
      address: string;
      createdAt: Date;
    }>;
    works: Array<{
      _id: string;
      workNumber: string;
      title: string;
      status: string;
      priority: string;
      totalAmount: number;
      paidAmount: number;
      paymentStatus: string;
      customerName: string;
      createdAt: Date;
    }>;
    payments: Array<{
      _id: string;
      receiptNumber: string;
      amount: number;
      paymentMethod: string;
      paymentDate: Date;
      category: string;
      customerName: string;
      workNumber?: string;
      createdAt: Date;
    }>;
    expenses: Array<{
      _id: string;
      title: string;
      category: string;
      amount: number;
      paymentMethod: string;
      vendorName?: string;
      expenseDate: Date;
      createdAt: Date;
    }>;
  };
}

async function sumAmountInRange(
  model: typeof Income | typeof Expense,
  dateField: 'paymentDate' | 'expenseDate',
  start: Date,
  end: Date
): Promise<number> {
  const sumExpression =
    model === Income ? { $ifNull: ['$signedAmount', '$amount'] } : '$amount';
  const match: Record<string, unknown> = { [dateField]: { $gte: start, $lt: end } };
  if (model === Expense) {
    match.isArchived = { $ne: true };
    match.isSalaryPayment = { $ne: true };
  }
  const result = await model.aggregate<{ total: number }>([
    { $match: match },
    { $group: { _id: null, total: { $sum: sumExpression } } },
  ]);
  return roundCurrency(result[0]?.total ?? 0);
}

async function sumPaidSalariesInRange(start: Date, end: Date): Promise<number> {
  const result = await SalaryPayment.aggregate<{ total: number }>([
    { $match: { status: 'paid', paymentDate: { $gte: start, $lt: end } } },
    { $group: { _id: null, total: { $sum: '$netAmount' } } },
  ]);
  return roundCurrency(result[0]?.total ?? 0);
}

export async function getDashboardSummary(requestedYear?: number): Promise<DashboardSummaryResult> {
  const now = new Date();
  const selectedYear = requestedYear ?? now.getFullYear();
  const tzOffset = getLocalUtcOffsetString(now);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);

  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const attendanceMonthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  const attendanceMonthEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));

  const selectedYearStart = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
  const selectedYearEnd = new Date(selectedYear + 1, 0, 1, 0, 0, 0, 0);

  const fiveYearStart = new Date(selectedYear - 4, 0, 1, 0, 0, 0, 0);

  const [
    todayIncome,
    todayExpenses,
    monthlyIncome,
    monthlyExpenses,
    monthlySalariesPaid,
    yearlyIncome,
    yearlyExpenses,
    yearlySalariesPaid,
    pendingWorksAgg,
    activeEmployees,
    paidSalariesThisMonth,
    salaryRecordsAll,
    attendanceThisMonth,
    totalCompletedWorks,
    totalWorks,
    monthlyIncomeAgg,
    monthlyExpenseAgg,
    monthlySalaryAgg,
    yearlyIncomeAgg,
    yearlyExpenseAgg,
    yearlySalaryAgg,
    recentCustomersRaw,
    recentWorksRaw,
    recentPaymentsRaw,
    recentExpensesRaw,
  ] = await Promise.all([
    sumAmountInRange(Income, 'paymentDate', todayStart, todayEnd),
    sumAmountInRange(Expense, 'expenseDate', todayStart, todayEnd),
    sumAmountInRange(Income, 'paymentDate', currentMonthStart, currentMonthEnd),
    sumAmountInRange(Expense, 'expenseDate', currentMonthStart, currentMonthEnd),
    sumPaidSalariesInRange(currentMonthStart, currentMonthEnd),
    sumAmountInRange(Income, 'paymentDate', selectedYearStart, selectedYearEnd),
    sumAmountInRange(Expense, 'expenseDate', selectedYearStart, selectedYearEnd),
    sumPaidSalariesInRange(selectedYearStart, selectedYearEnd),
    Work.aggregate<{ totalPending: number; count: number }>([
      {
        $match: {
          status: { $ne: 'cancelled' },
          $expr: { $gt: ['$totalAmount', '$paidAmount'] },
        },
      },
      {
        $group: {
          _id: null,
          totalPending: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Employee.find({ isActive: true }).select('_id salaryType baseSalary').lean(),
    SalaryPayment.find({ paymentMonth: currentMonth, status: 'paid' })
      .select('employeeId paymentType netAmount')
      .lean(),
    SalaryRecord.find({ $or: [{ salaryMonth: currentMonth }, { pendingAmount: { $gt: 0 } }] })
      .select('employeeId salaryMonth earnedSalary paidAmount pendingAmount')
      .lean(),
    Attendance.aggregate<{ _id: string; effectiveDays: number }>([
      {
        $match: {
          date: { $gte: attendanceMonthStart, $lt: attendanceMonthEnd },
          status: { $in: ['present', 'half_day'] },
        },
      },
      {
        $group: {
          _id: { $toString: '$employeeId' },
          effectiveDays: {
            $sum: {
              $cond: [{ $eq: ['$status', 'present'] }, 1, 0.5],
            },
          },
        },
      },
    ]),
    Work.countDocuments({ status: 'completed' }),
    Work.countDocuments(),
    Income.aggregate<{ _id: number; total: number }>([
      { $match: { paymentDate: { $gte: selectedYearStart, $lt: selectedYearEnd } } },
      {
        $group: {
          _id: { $month: { date: '$paymentDate', timezone: tzOffset } },
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
    Expense.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: selectedYearStart, $lt: selectedYearEnd },
        },
      },
      {
        $group: {
          _id: { $month: { date: '$expenseDate', timezone: tzOffset } },
          total: { $sum: '$amount' },
        },
      },
    ]),
    SalaryPayment.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          status: 'paid',
          paymentDate: { $gte: selectedYearStart, $lt: selectedYearEnd },
        },
      },
      {
        $group: {
          _id: { $month: { date: '$paymentDate', timezone: tzOffset } },
          total: { $sum: '$netAmount' },
        },
      },
    ]),
    Income.aggregate<{ _id: number; total: number }>([
      { $match: { paymentDate: { $gte: fiveYearStart, $lt: selectedYearEnd } } },
      {
        $group: {
          _id: { $year: { date: '$paymentDate', timezone: tzOffset } },
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
    Expense.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: fiveYearStart, $lt: selectedYearEnd },
        },
      },
      {
        $group: {
          _id: { $year: { date: '$expenseDate', timezone: tzOffset } },
          total: { $sum: '$amount' },
        },
      },
    ]),
    SalaryPayment.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          status: 'paid',
          paymentDate: { $gte: fiveYearStart, $lt: selectedYearEnd },
        },
      },
      {
        $group: {
          _id: { $year: { date: '$paymentDate', timezone: tzOffset } },
          total: { $sum: '$netAmount' },
        },
      },
    ]),
    Customer.find().sort({ createdAt: -1 }).limit(5).select('name phone address createdAt').lean(),
    Work.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate<{ customerId: { name: string } | null }>('customerId', 'name')
      .select('workNumber title status priority totalAmount paidAmount paymentStatus customerId createdAt')
      .lean(),
    Income.find()
      .sort({ paymentDate: -1, createdAt: -1 })
      .limit(5)
      .populate<{ customerId: { name: string } | null }>('customerId', 'name')
      .populate<{ workId: { workNumber: string } | null }>('workId', 'workNumber')
      .select('receiptNumber amount paymentMethod paymentDate category customerId workId createdAt')
      .lean(),
    Expense.find({ isArchived: { $ne: true } })
      .sort({ expenseDate: -1, createdAt: -1 })
      .limit(5)
      .select('title category categoryName amount paymentMethod vendorName expenseDate createdAt')
      .lean(),
  ]);

  const fullPaidEmployeeSet = new Set<string>();
  const partialPaidByEmployee = new Map<string, number>();
  for (const item of paidSalariesThisMonth) {
    const empId = item.employeeId.toString();
    if (!item.paymentType || item.paymentType === 'salary') {
      fullPaidEmployeeSet.add(empId);
    } else {
      partialPaidByEmployee.set(
        empId,
        roundCurrency((partialPaidByEmployee.get(empId) ?? 0) + (item.netAmount ?? 0))
      );
    }
  }

  const currentMonthRecordByEmployee = new Map<string, number>();
  const priorMonthsPendingByEmployee = new Map<string, number>();
  for (const rec of salaryRecordsAll) {
    const empId = rec.employeeId.toString();
    if (rec.salaryMonth === currentMonth) {
      currentMonthRecordByEmployee.set(empId, rec.pendingAmount ?? 0);
    } else if ((rec.pendingAmount ?? 0) > 0) {
      priorMonthsPendingByEmployee.set(
        empId,
        roundCurrency((priorMonthsPendingByEmployee.get(empId) ?? 0) + rec.pendingAmount)
      );
    }
  }

  const attendanceDaysByEmployee = new Map(
    attendanceThisMonth.map((entry) => [entry._id, entry.effectiveDays])
  );

  let employeeSalaryPending = 0;
  let pendingSalaryEmployeesCount = 0;

  for (const emp of activeEmployees) {
    const empId = emp._id.toString();
    const priorPending = priorMonthsPendingByEmployee.get(empId) ?? 0;
    let currentPending = 0;

    if (currentMonthRecordByEmployee.has(empId)) {
      currentPending = currentMonthRecordByEmployee.get(empId) ?? 0;
    } else if (!fullPaidEmployeeSet.has(empId)) {
      const estimatedGross =
        emp.salaryType === 'monthly'
          ? emp.baseSalary
          : roundCurrency((attendanceDaysByEmployee.get(empId) ?? 0) * emp.baseSalary);
      const alreadyPaidPartial = partialPaidByEmployee.get(empId) ?? 0;
      const diff = roundCurrency(estimatedGross - alreadyPaidPartial);
      currentPending = diff > 0 ? diff : 0;
    }

    const totalEmpPending = roundCurrency(priorPending + currentPending);
    if (totalEmpPending > 0) {
      pendingSalaryEmployeesCount += 1;
      employeeSalaryPending = roundCurrency(employeeSalaryPending + totalEmpPending);
    }
  }

  const monthlyIncomeMap = new Map(monthlyIncomeAgg.map((m) => [m._id, roundCurrency(m.total)]));
  const monthlyExpenseMap = new Map(monthlyExpenseAgg.map((m) => [m._id, roundCurrency(m.total)]));
  const monthlySalaryMap = new Map(monthlySalaryAgg.map((m) => [m._id, roundCurrency(m.total)]));

  const monthlyChart = MONTH_LABELS.map((monthLabel, index) => {
    const month = index + 1;
    const income = monthlyIncomeMap.get(month) ?? 0;
    const expenses = monthlyExpenseMap.get(month) ?? 0;
    const salariesPaid = monthlySalaryMap.get(month) ?? 0;
    const totalExpensesWithSalaries = roundCurrency(expenses + salariesPaid);
    const profit = roundCurrency(income - totalExpensesWithSalaries);

    return {
      month,
      monthLabel,
      income,
      expenses,
      salariesPaid,
      totalExpensesWithSalaries,
      profit,
    };
  });

  const yearlyIncomeMap = new Map(yearlyIncomeAgg.map((y) => [y._id, roundCurrency(y.total)]));
  const yearlyExpenseMap = new Map(yearlyExpenseAgg.map((y) => [y._id, roundCurrency(y.total)]));
  const yearlySalaryMap = new Map(yearlySalaryAgg.map((y) => [y._id, roundCurrency(y.total)]));

  const yearlyChart = Array.from({ length: 5 }, (_, idx) => {
    const year = selectedYear - 4 + idx;
    const income = yearlyIncomeMap.get(year) ?? 0;
    const expenses = yearlyExpenseMap.get(year) ?? 0;
    const salariesPaid = yearlySalaryMap.get(year) ?? 0;
    const totalExpensesWithSalaries = roundCurrency(expenses + salariesPaid);
    const profit = roundCurrency(income - totalExpensesWithSalaries);

    return {
      year,
      income,
      expenses,
      salariesPaid,
      totalExpensesWithSalaries,
      profit,
    };
  });

  const pendingCustomerPayments = roundCurrency(pendingWorksAgg[0]?.totalPending ?? 0);
  const pendingCustomerWorksCount = pendingWorksAgg[0]?.count ?? 0;
  const monthlyNetProfit = roundCurrency(monthlyIncome - monthlyExpenses - monthlySalariesPaid);
  const netProfit = roundCurrency(yearlyIncome - yearlyExpenses - yearlySalariesPaid);

  return {
    selectedYear,
    currentMonth,
    stats: {
      todayIncome,
      todayExpenses,
      monthlyIncome,
      monthlyExpenses,
      monthlySalariesPaid,
      monthlyNetProfit,
      yearlyIncome,
      yearlyExpenses,
      yearlySalariesPaid,
      pendingCustomerPayments,
      pendingCustomerWorksCount,
      employeeSalaryPending,
      pendingSalaryEmployeesCount,
      totalCompletedWorks,
      totalWorks,
      netProfit,
    },
    charts: {
      monthly: monthlyChart,
      yearly: yearlyChart,
    },
    recentActivity: {
      customers: recentCustomersRaw.map((c) => ({
        _id: c._id.toString(),
        name: c.name,
        phone: c.phone,
        address: c.address,
        createdAt: c.createdAt,
      })),
      works: recentWorksRaw.map((w) => ({
        _id: w._id.toString(),
        workNumber: w.workNumber,
        title: w.title,
        status: w.status,
        priority: w.priority,
        totalAmount: w.totalAmount,
        paidAmount: w.paidAmount,
        paymentStatus: w.paymentStatus,
        customerName: w.customerId?.name ?? 'Unknown Customer',
        createdAt: w.createdAt,
      })),
      payments: recentPaymentsRaw.map((p) => ({
        _id: p._id.toString(),
        receiptNumber: p.receiptNumber,
        amount: p.amount,
        paymentMethod: p.paymentMethod,
        paymentDate: p.paymentDate,
        category: p.category,
        customerName: p.customerId?.name ?? 'General Income',
        workNumber: p.workId?.workNumber,
        createdAt: p.createdAt,
      })),
      expenses: recentExpensesRaw.map((e) => ({
        _id: e._id.toString(),
        title: e.title,
        category: e.category,
        amount: e.amount,
        paymentMethod: e.paymentMethod,
        vendorName: e.vendorName,
        expenseDate: e.expenseDate,
        createdAt: e.createdAt,
      })),
    },
  };
}
