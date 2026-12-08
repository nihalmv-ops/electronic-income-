import mongoose from 'mongoose';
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
import {
  BUSINESS_TIMEZONE,
  IST_OFFSET_STRING,
  formatIstDateLabel,
  getIstCalendarParts,
  getIstMonthBoundaries,
  getIstYearBoundaries,
  resolveReportDateRange,
} from '../utils/istDate';
import { roundCurrency } from '../utils/money';
import type { FinancialReportQuery } from '../validations/report.validation';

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

async function computeCustomerPendingReport(): Promise<{
  totalBilled: number;
  totalReceived: number;
  totalPending: number;
  customersCount: number;
  items: CustomerPendingReportItem[];
}> {
  const [customers, workAgg, incomeAgg] = await Promise.all([
    Customer.find({ isArchived: { $ne: true } })
      .select('customerId name phone location')
      .lean(),
    Work.aggregate<{ _id: mongoose.Types.ObjectId; totalBill: number; worksCount: number }>([
      { $match: { status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: '$customerId',
          totalBill: { $sum: '$totalAmount' },
          worksCount: { $sum: 1 },
        },
      },
    ]),
    Income.aggregate<{ _id: mongoose.Types.ObjectId; totalPaid: number }>([
      { $match: { customerId: { $ne: null } } },
      {
        $group: {
          _id: '$customerId',
          totalPaid: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
  ]);

  const workMap = new Map(workAgg.map((w) => [w._id.toString(), w]));
  const incomeMap = new Map(incomeAgg.map((i) => [i._id.toString(), roundCurrency(i.totalPaid)]));

  const items: CustomerPendingReportItem[] = [];
  let totalBilled = 0;
  let totalReceived = 0;
  let totalPending = 0;

  for (const cust of customers) {
    const id = cust._id.toString();
    const w = workMap.get(id);
    const billed = roundCurrency(w?.totalBill ?? 0);
    const received = roundCurrency(Math.max(0, incomeMap.get(id) ?? 0));
    const pending = roundCurrency(Math.max(0, billed - received));

    totalBilled = roundCurrency(totalBilled + billed);
    totalReceived = roundCurrency(totalReceived + received);

    if (pending > 0) {
      totalPending = roundCurrency(totalPending + pending);
      items.push({
        customerId: id,
        customerCode: cust.customerId,
        name: cust.name,
        phone: cust.phone,
        location: cust.location || '',
        worksCount: w?.worksCount ?? 0,
        totalBill: billed,
        totalPaymentsReceived: received,
        pendingAmount: pending,
      });
    }
  }

  items.sort((a, b) => b.pendingAmount - a.pendingAmount);

  return {
    totalBilled,
    totalReceived,
    totalPending,
    customersCount: items.length,
    items,
  };
}

async function computeEmployeeSalaryReport(params: {
  month?: string;
  year?: number;
  start?: Date;
  end?: Date;
}): Promise<{
  totalEarned: number;
  totalPaid: number;
  totalAdvances: number;
  totalPending: number;
  items: EmployeeSalaryReportItem[];
}> {
  const currentIstMonth = getIstCalendarParts().monthStr;
  const currentMonthBounds = getIstMonthBoundaries(currentIstMonth);

  const recordMatch: Record<string, unknown> = {};
  if (params.month) {
    recordMatch.salaryMonth = params.month;
  } else if (params.year) {
    recordMatch.salaryMonth = { $regex: `^${params.year}-` };
  }

  const paymentMatch: Record<string, unknown> = { status: 'paid' };
  if (params.start && params.end) {
    paymentMatch.paymentDate = { $gte: params.start, $lt: params.end };
  } else if (params.month) {
    paymentMatch.paymentMonth = params.month;
  } else if (params.year) {
    paymentMatch.paymentMonth = { $regex: `^${params.year}-` };
  }

  const [employees, salaryRecords, salaryPayments, currentMonthAttendance] = await Promise.all([
    Employee.find()
      .sort({ isActive: -1, name: 1 })
      .select('employeeCode name role salaryType baseSalary monthlySalary dailyWage isActive')
      .lean(),
    SalaryRecord.find(recordMatch)
      .select('employeeId salaryMonth earnedSalary paidAmount pendingAmount')
      .lean(),
    SalaryPayment.find(paymentMatch)
      .select('employeeId paymentMonth paymentType netAmount')
      .lean(),
    Attendance.aggregate<{ _id: string; eligibleDays: number }>([
      {
        $match: {
          date: { $gte: currentMonthBounds.start, $lt: currentMonthBounds.end },
          status: { $in: ['present', 'half_day', 'paid_leave', 'leave'] },
        },
      },
      {
        $group: {
          _id: { $toString: '$employeeId' },
          eligibleDays: { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 0.5, 1] } },
        },
      },
    ]),
  ]);

  const earnedByEmp = new Map<string, number>();
  const pendingRecordsByEmp = new Map<string, number>();
  const hasCurrentMonthRecord = new Set<string>();

  for (const rec of salaryRecords) {
    const empId = rec.employeeId.toString();
    earnedByEmp.set(empId, roundCurrency((earnedByEmp.get(empId) ?? 0) + rec.earnedSalary));
    pendingRecordsByEmp.set(
      empId,
      roundCurrency((pendingRecordsByEmp.get(empId) ?? 0) + rec.pendingAmount)
    );
    if (rec.salaryMonth === currentIstMonth) {
      hasCurrentMonthRecord.add(empId);
    }
  }

  const paidByEmp = new Map<string, number>();
  const advancesByEmp = new Map<string, number>();
  const currentMonthFullPaidSet = new Set<string>();
  const currentMonthPaidSum = new Map<string, number>();

  for (const pay of salaryPayments) {
    const empId = pay.employeeId.toString();
    paidByEmp.set(empId, roundCurrency((paidByEmp.get(empId) ?? 0) + pay.netAmount));
    if (pay.paymentType === 'advance') {
      advancesByEmp.set(empId, roundCurrency((advancesByEmp.get(empId) ?? 0) + pay.netAmount));
    }
    if (pay.paymentMonth === currentIstMonth) {
      if (!pay.paymentType || pay.paymentType === 'salary') {
        currentMonthFullPaidSet.add(empId);
      }
      currentMonthPaidSum.set(
        empId,
        roundCurrency((currentMonthPaidSum.get(empId) ?? 0) + pay.netAmount)
      );
    }
  }

  const attMap = new Map(currentMonthAttendance.map((a) => [a._id, a.eligibleDays]));

  let totalEarned = 0;
  let totalPaid = 0;
  let totalAdvances = 0;
  let totalPending = 0;

  const items: EmployeeSalaryReportItem[] = employees.map((emp) => {
    const id = emp._id.toString();
    const salaryEarned = earnedByEmp.get(id) ?? 0;
    const salaryPaid = paidByEmp.get(id) ?? 0;
    const advancePayments = advancesByEmp.get(id) ?? 0;

    let pendingSalary = pendingRecordsByEmp.get(id) ?? 0;
    // Include current month ungenerated liability when reporting unfiltered / current month
    const includeCurrentEst = !params.month || params.month === currentIstMonth;
    if (
      includeCurrentEst &&
      emp.isActive &&
      !hasCurrentMonthRecord.has(id) &&
      !currentMonthFullPaidSet.has(id)
    ) {
      const rate =
        emp.salaryType === 'monthly'
          ? emp.monthlySalary || emp.baseSalary
          : emp.dailyWage || emp.baseSalary;
      const est =
        emp.salaryType === 'monthly' ? rate : roundCurrency((attMap.get(id) ?? 0) * rate);
      const paidCurr = currentMonthPaidSum.get(id) ?? 0;
      pendingSalary = roundCurrency(pendingSalary + Math.max(0, roundCurrency(est - paidCurr)));
    }

    totalEarned = roundCurrency(totalEarned + salaryEarned);
    totalPaid = roundCurrency(totalPaid + salaryPaid);
    totalAdvances = roundCurrency(totalAdvances + advancePayments);
    totalPending = roundCurrency(totalPending + pendingSalary);

    return {
      employeeId: id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      role: emp.role,
      salaryType: emp.salaryType,
      isActive: emp.isActive,
      salaryEarned,
      salaryPaid,
      advancePayments,
      pendingSalary,
    };
  });

  return {
    totalEarned,
    totalPaid,
    totalAdvances,
    totalPending,
    items,
  };
}

export async function getFinancialOverviewReport(query: FinancialReportQuery) {
  const range = resolveReportDateRange({
    preset: query.preset,
    startDate: query.startDate,
    endDate: query.endDate,
    month: query.month,
    year: query.year,
  });

  const targetMonth = query.month ?? range.month;
  const targetYear = query.year ?? range.year;
  const monthBounds = getIstMonthBoundaries(targetMonth);
  const yearBounds = getIstYearBoundaries(targetYear);
  const fiveYearStart = getIstYearBoundaries(targetYear - 4).start;

  const [
    periodIncomeAgg,
    periodOpExpAgg,
    periodSalaryAgg,
    periodWorksCount,
    periodCompletedWorksCount,
    periodExpenseCategoriesAgg,
    periodPaymentMethodsAgg,
    // Monthly detail datasets (IST month)
    monthlyIncomeRows,
    monthlyExpenseRows,
    monthlySalaryPaymentRows,
    monthlySalaryRecordsRows,
    monthlyDailyIncomeAgg,
    monthlyDailyExpenseAgg,
    monthlyDailySalaryAgg,
    // Yearly datasets (IST year)
    yearlyMonthlyIncomeAgg,
    yearlyMonthlyExpenseAgg,
    yearlyMonthlySalaryAgg,
    yearlyComparisonIncomeAgg,
    yearlyComparisonExpenseAgg,
    yearlyComparisonSalaryAgg,
    yearlyComparisonJobsAgg,
    customerPendingReport,
    globalSalaryReport,
    periodSalaryReport,
  ] = await Promise.all([
    // Period Income (cash received net of refunds)
    Income.aggregate<{ total: number; count: number; refundsTotal: number }>([
      { $match: { paymentDate: { $gte: range.start, $lt: range.end } } },
      {
        $group: {
          _id: null,
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
          count: { $sum: 1 },
          refundsTotal: {
            $sum: {
              $cond: [
                { $eq: ['$entryType', 'refund'] },
                { $abs: { $ifNull: ['$signedAmount', '$amount'] } },
                0,
              ],
            },
          },
        },
      },
    ]),
    // Period Operating Expenses (EXCLUDES isSalaryPayment so salaries are never double-counted)
    Expense.aggregate<{ total: number; count: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: range.start, $lt: range.end },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]),
    // Period Employee Salary Expenses
    SalaryPayment.aggregate<{ total: number; advancesTotal: number; count: number }>([
      {
        $match: {
          status: 'paid',
          paymentDate: { $gte: range.start, $lt: range.end },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$netAmount' },
          advancesTotal: {
            $sum: { $cond: [{ $eq: ['$paymentType', 'advance'] }, '$netAmount', 0] },
          },
          count: { $sum: 1 },
        },
      },
    ]),
    Work.countDocuments({
      status: { $ne: 'cancelled' },
      registrationDate: { $gte: range.start, $lt: range.end },
    }),
    Work.countDocuments({
      status: 'completed',
      completedDate: { $gte: range.start, $lt: range.end },
    }),
    // Expense category breakdown (operating categories)
    Expense.aggregate<{ _id: string; categoryName: string; total: number; count: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: range.start, $lt: range.end },
        },
      },
      {
        $group: {
          _id: '$category',
          categoryName: { $first: '$categoryName' },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]),
    // Income Payment Method breakdown
    Income.aggregate<{ _id: string; total: number; count: number }>([
      { $match: { paymentDate: { $gte: range.start, $lt: range.end } } },
      {
        $group: {
          _id: '$paymentMethod',
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]),
    // Monthly detail queries (monthBounds)
    Income.find({ paymentDate: { $gte: monthBounds.start, $lt: monthBounds.end } })
      .sort({ paymentDate: -1 })
      .populate('customerId', 'customerId name phone location')
      .populate('workId', 'workNumber title totalAmount paidAmount paymentStatus')
      .lean(),
    Expense.find({
      isArchived: { $ne: true },
      isSalaryPayment: { $ne: true },
      expenseDate: { $gte: monthBounds.start, $lt: monthBounds.end },
    })
      .sort({ expenseDate: -1 })
      .populate('workId', 'workNumber title')
      .lean(),
    SalaryPayment.find({
      status: 'paid',
      paymentDate: { $gte: monthBounds.start, $lt: monthBounds.end },
    })
      .sort({ paymentDate: -1 })
      .populate('employeeId', 'employeeCode name role salaryType')
      .lean(),
    SalaryRecord.find({ salaryMonth: targetMonth })
      .sort({ createdAt: -1 })
      .populate('employeeId', 'employeeCode name role salaryType')
      .lean(),
    // Daily breakdown inside targetMonth (IST)
    Income.aggregate<{ _id: number; total: number }>([
      { $match: { paymentDate: { $gte: monthBounds.start, $lt: monthBounds.end } } },
      {
        $group: {
          _id: { $dayOfMonth: { date: '$paymentDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
    Expense.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: monthBounds.start, $lt: monthBounds.end },
        },
      },
      {
        $group: {
          _id: { $dayOfMonth: { date: '$expenseDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: '$amount' },
        },
      },
    ]),
    SalaryPayment.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          status: 'paid',
          paymentDate: { $gte: monthBounds.start, $lt: monthBounds.end },
        },
      },
      {
        $group: {
          _id: { $dayOfMonth: { date: '$paymentDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: '$netAmount' },
        },
      },
    ]),
    // Yearly Monthly Chart (12 months for targetYear in IST)
    Income.aggregate<{ _id: number; total: number }>([
      { $match: { paymentDate: { $gte: yearBounds.start, $lt: yearBounds.end } } },
      {
        $group: {
          _id: { $month: { date: '$paymentDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
    Expense.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: yearBounds.start, $lt: yearBounds.end },
        },
      },
      {
        $group: {
          _id: { $month: { date: '$expenseDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: '$amount' },
        },
      },
    ]),
    SalaryPayment.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          status: 'paid',
          paymentDate: { $gte: yearBounds.start, $lt: yearBounds.end },
        },
      },
      {
        $group: {
          _id: { $month: { date: '$paymentDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: '$netAmount' },
        },
      },
    ]),
    // 5-Year Comparison in IST
    Income.aggregate<{ _id: number; total: number }>([
      { $match: { paymentDate: { $gte: fiveYearStart, $lt: yearBounds.end } } },
      {
        $group: {
          _id: { $year: { date: '$paymentDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
    Expense.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          isArchived: { $ne: true },
          isSalaryPayment: { $ne: true },
          expenseDate: { $gte: fiveYearStart, $lt: yearBounds.end },
        },
      },
      {
        $group: {
          _id: { $year: { date: '$expenseDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: '$amount' },
        },
      },
    ]),
    SalaryPayment.aggregate<{ _id: number; total: number }>([
      {
        $match: {
          status: 'paid',
          paymentDate: { $gte: fiveYearStart, $lt: yearBounds.end },
        },
      },
      {
        $group: {
          _id: { $year: { date: '$paymentDate', timezone: IST_OFFSET_STRING } },
          total: { $sum: '$netAmount' },
        },
      },
    ]),
    Work.aggregate<{ _id: number; count: number }>([
      {
        $match: {
          status: { $ne: 'cancelled' },
          registrationDate: { $gte: fiveYearStart, $lt: yearBounds.end },
        },
      },
      {
        $group: {
          _id: { $year: { date: '$registrationDate', timezone: IST_OFFSET_STRING } },
          count: { $sum: 1 },
        },
      },
    ]),
    computeCustomerPendingReport(),
    computeEmployeeSalaryReport({}),
    computeEmployeeSalaryReport({
      month: query.preset === 'this_month' || query.preset === 'previous_month' ? targetMonth : undefined,
      year: query.preset === 'this_year' || query.preset === 'previous_year' ? targetYear : undefined,
      start: range.start,
      end: range.end,
    }),
  ]);

  const totalIncomeReceived = roundCurrency(periodIncomeAgg[0]?.total ?? 0);
  const totalRefunds = roundCurrency(periodIncomeAgg[0]?.refundsTotal ?? 0);
  const operatingExpenses = roundCurrency(periodOpExpAgg[0]?.total ?? 0);
  const employeeSalaryExpenses = roundCurrency(periodSalaryAgg[0]?.total ?? 0);
  const totalExpenses = roundCurrency(operatingExpenses + employeeSalaryExpenses);
  const netProfit = roundCurrency(totalIncomeReceived - totalExpenses);

  // Build Expense Category Breakdown (Operating Categories + Employee Salaries as single slice)
  const expenseCategories = periodExpenseCategoriesAgg.map((cat) => ({
    category: cat._id,
    categoryName: cat.categoryName || cat._id,
    amount: roundCurrency(cat.total),
    count: cat.count,
    percentage: totalExpenses > 0 ? roundCurrency((cat.total / totalExpenses) * 100) : 0,
  }));
  if (employeeSalaryExpenses > 0) {
    expenseCategories.push({
      category: 'employee_salaries',
      categoryName: 'Employee salaries',
      amount: employeeSalaryExpenses,
      count: periodSalaryAgg[0]?.count ?? 0,
      percentage:
        totalExpenses > 0 ? roundCurrency((employeeSalaryExpenses / totalExpenses) * 100) : 0,
    });
    expenseCategories.sort((a, b) => b.amount - a.amount);
  }

  const paymentMethodBreakdown = periodPaymentMethodsAgg.map((m) => ({
    paymentMethod: m._id,
    amount: roundCurrency(m.total),
    count: m.count,
    percentage:
      totalIncomeReceived > 0 ? roundCurrency((m.total / totalIncomeReceived) * 100) : 0,
  }));

  // Monthly P&L Summary & Customer Payment Breakdown for `targetMonth`
  const mIncMap = new Map(monthlyDailyIncomeAgg.map((d) => [d._id, roundCurrency(d.total)]));
  const mExpMap = new Map(monthlyDailyExpenseAgg.map((d) => [d._id, roundCurrency(d.total)]));
  const mSalMap = new Map(monthlyDailySalaryAgg.map((d) => [d._id, roundCurrency(d.total)]));

  const monthlyDailyBreakdown = Array.from({ length: monthBounds.daysInMonth }, (_, idx) => {
    const day = idx + 1;
    const income = mIncMap.get(day) ?? 0;
    const opExp = mExpMap.get(day) ?? 0;
    const salExp = mSalMap.get(day) ?? 0;
    const totalExp = roundCurrency(opExp + salExp);
    return {
      day,
      date: `${targetMonth}-${String(day).padStart(2, '0')}`,
      income,
      operatingExpenses: opExp,
      salaryExpenses: salExp,
      totalExpenses: totalExp,
      profit: roundCurrency(income - totalExp),
    };
  });

  const mIncomeTotal = roundCurrency(
    monthlyIncomeRows.reduce((s, r) => s + (r.signedAmount ?? r.amount), 0)
  );
  const mOpExpTotal = roundCurrency(monthlyExpenseRows.reduce((s, r) => s + r.amount, 0));
  const mSalaryTotal = roundCurrency(
    monthlySalaryPaymentRows.reduce((s, r) => s + r.netAmount, 0)
  );
  const mTotalExpenses = roundCurrency(mOpExpTotal + mSalaryTotal);
  const mNetProfit = roundCurrency(mIncomeTotal - mTotalExpenses);

  // Customer Payment Report inside targetMonth
  const mCustPayMap = new Map<
    string,
    { customerId: string; customerCode: string; name: string; phone: string; amount: number; count: number }
  >();
  for (const row of monthlyIncomeRows) {
    const cust =
      typeof row.customerId === 'object' && row.customerId !== null
        ? (row.customerId as unknown as {
            _id: mongoose.Types.ObjectId;
            customerId: string;
            name: string;
            phone: string;
          })
        : null;
    const id = cust?._id?.toString() ?? 'general';
    const existing = mCustPayMap.get(id) ?? {
      customerId: id,
      customerCode: cust?.customerId ?? 'GENERAL',
      name: cust?.name ?? 'General Customer',
      phone: cust?.phone ?? '—',
      amount: 0,
      count: 0,
    };
    existing.amount = roundCurrency(existing.amount + (row.signedAmount ?? row.amount));
    existing.count += 1;
    mCustPayMap.set(id, existing);
  }

  // Yearly 12-month Chart & P&L for `targetYear`
  const yIncMap = new Map(yearlyMonthlyIncomeAgg.map((m) => [m._id, roundCurrency(m.total)]));
  const yExpMap = new Map(yearlyMonthlyExpenseAgg.map((m) => [m._id, roundCurrency(m.total)]));
  const ySalMap = new Map(yearlyMonthlySalaryAgg.map((m) => [m._id, roundCurrency(m.total)]));

  const yearlyMonthlyChart = MONTH_LABELS.map((label, idx) => {
    const m = idx + 1;
    const income = yIncMap.get(m) ?? 0;
    const opExp = yExpMap.get(m) ?? 0;
    const salExp = ySalMap.get(m) ?? 0;
    const totalExp = roundCurrency(opExp + salExp);
    return {
      month: m,
      monthKey: `${targetYear}-${String(m).padStart(2, '0')}`,
      label,
      income,
      operatingExpenses: opExp,
      salaryExpenses: salExp,
      totalExpenses: totalExp,
      profit: roundCurrency(income - totalExp),
    };
  });

  const yIncomeTotal = roundCurrency(yearlyMonthlyChart.reduce((s, r) => s + r.income, 0));
  const yOpExpTotal = roundCurrency(
    yearlyMonthlyChart.reduce((s, r) => s + r.operatingExpenses, 0)
  );
  const ySalaryTotal = roundCurrency(yearlyMonthlyChart.reduce((s, r) => s + r.salaryExpenses, 0));
  const yTotalExpenses = roundCurrency(yOpExpTotal + ySalaryTotal);
  const yNetProfit = roundCurrency(yIncomeTotal - yTotalExpenses);

  // 5-Year Business Comparison
  const compIncMap = new Map(yearlyComparisonIncomeAgg.map((y) => [y._id, roundCurrency(y.total)]));
  const compExpMap = new Map(yearlyComparisonExpenseAgg.map((y) => [y._id, roundCurrency(y.total)]));
  const compSalMap = new Map(yearlyComparisonSalaryAgg.map((y) => [y._id, roundCurrency(y.total)]));
  const compJobsMap = new Map(yearlyComparisonJobsAgg.map((y) => [y._id, y.count]));

  const yearlyComparison = Array.from({ length: 5 }, (_, idx) => {
    const yr = targetYear - 4 + idx;
    const income = compIncMap.get(yr) ?? 0;
    const opExp = compExpMap.get(yr) ?? 0;
    const salExp = compSalMap.get(yr) ?? 0;
    const totalExp = roundCurrency(opExp + salExp);
    return {
      year: yr,
      income,
      operatingExpenses: opExp,
      salaryExpenses: salExp,
      totalExpenses: totalExp,
      netProfit: roundCurrency(income - totalExp),
      repairJobsCount: compJobsMap.get(yr) ?? 0,
    };
  });

  return {
    timezone: BUSINESS_TIMEZONE,
    filter: {
      preset: range.preset,
      label: range.label,
      startDate: range.startLabel,
      endDate: range.endLabel,
      month: targetMonth,
      year: targetYear,
    },
    dashboard: {
      totalIncomeReceived,
      totalRefunds,
      totalBusinessExpenses: operatingExpenses,
      employeeSalaryExpenses,
      totalExpenses,
      netProfit,
      pendingCustomerPayments: customerPendingReport.totalPending,
      pendingEmployeeSalaries: globalSalaryReport.totalPending,
      totalRepairJobs: periodWorksCount,
      completedRepairJobs: periodCompletedWorksCount,
    },
    monthlyReport: {
      month: targetMonth,
      profitAndLoss: {
        income: mIncomeTotal,
        operatingExpenses: mOpExpTotal,
        salaryExpenses: mSalaryTotal,
        totalExpenses: mTotalExpenses,
        netProfit: mNetProfit,
        profitMarginPercent: mIncomeTotal > 0 ? roundCurrency((mNetProfit / mIncomeTotal) * 100) : 0,
      },
      incomeItems: monthlyIncomeRows,
      expenseItems: monthlyExpenseRows,
      salaryPayments: monthlySalaryPaymentRows,
      salaryRecords: monthlySalaryRecordsRows,
      customerPayments: Array.from(mCustPayMap.values()).sort((a, b) => b.amount - a.amount),
      dailyBreakdown: monthlyDailyBreakdown,
    },
    yearlyReport: {
      year: targetYear,
      profitAndLoss: {
        income: yIncomeTotal,
        operatingExpenses: yOpExpTotal,
        salaryExpenses: ySalaryTotal,
        totalExpenses: yTotalExpenses,
        netProfit: yNetProfit,
        profitMarginPercent: yIncomeTotal > 0 ? roundCurrency((yNetProfit / yIncomeTotal) * 100) : 0,
      },
      monthlyBreakdown: yearlyMonthlyChart,
      yearlyComparison,
    },
    charts: {
      monthlyIncomeVsExpenses: yearlyMonthlyChart,
      yearlyIncomeVsExpenses: yearlyComparison,
      monthlyProfitChart: yearlyMonthlyChart.map((m) => ({
        month: m.month,
        label: m.label,
        profit: m.profit,
      })),
      expenseCategoryBreakdown: expenseCategories,
      paymentMethodBreakdown,
    },
    customerPendingReport,
    employeeSalaryReport: periodSalaryReport,
  };
}

export async function getExportTransactions(query: FinancialReportQuery) {
  const range = resolveReportDateRange({
    preset: query.preset,
    startDate: query.startDate,
    endDate: query.endDate,
    month: query.month,
    year: query.year,
  });

  const [incomeRows, operatingExpenseRows, salaryPaymentRows, salaryReport, customerPending] =
    await Promise.all([
      Income.find({ paymentDate: { $gte: range.start, $lt: range.end } })
        .sort({ paymentDate: -1 })
        .populate('customerId', 'customerId name phone location')
        .populate('workId', 'workNumber title totalAmount paidAmount paymentStatus')
        .lean(),
      Expense.find({
        isArchived: { $ne: true },
        isSalaryPayment: { $ne: true },
        expenseDate: { $gte: range.start, $lt: range.end },
      })
        .sort({ expenseDate: -1 })
        .populate('workId', 'workNumber title')
        .lean(),
      SalaryPayment.find({
        status: 'paid',
        paymentDate: { $gte: range.start, $lt: range.end },
      })
        .sort({ paymentDate: -1 })
        .populate('employeeId', 'employeeCode name role salaryType')
        .populate('linkedExpenseId', 'expenseId')
        .lean(),
      computeEmployeeSalaryReport({
        month: query.month,
        year: query.year,
        start: range.start,
        end: range.end,
      }),
      computeCustomerPendingReport(),
    ]);

  return {
    range: {
      ...range,
      istGeneratedAt: `${formatIstDateLabel(new Date())} IST`,
    },
    incomeRows,
    operatingExpenseRows,
    salaryPaymentRows,
    salaryReport,
    customerPending,
  };
}
