import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Receipt,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatCard } from '../components/dashboard/StatCard';
import { ApiClientError } from '../services/apiClient';
import { reportService } from '../services/reportService';
import type { FinancialOverviewResponse, ReportDatePreset } from '../types/report.types';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatEnumLabel,
} from '../utils/formatters';

const DATE_PRESETS: Array<{ key: ReportDatePreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'previous_month', label: 'Previous Month' },
  { key: 'this_year', label: 'This Year' },
  { key: 'previous_year', label: 'Previous Year' },
  { key: 'custom', label: 'Custom Range' },
];

const PIE_COLORS = ['#facc15', '#22c55e', '#38bdf8', '#fb7185', '#a855f7', '#fb923c', '#94a3b8'];

export function ReportsPage() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayIso = now.toISOString().slice(0, 10);

  const [preset, setPreset] = useState<ReportDatePreset>('this_month');
  const [startDate, setStartDate] = useState(`${currentMonth}-01`);
  const [endDate, setEndDate] = useState(todayIso);
  const [month, setMonth] = useState(currentMonth);
  const [year, setYear] = useState(currentYear);

  const [activeTab, setActiveTab] = useState<
    'overview' | 'monthly' | 'yearly' | 'customer_pending' | 'employee_salary'
  >('overview');

  const [data, setData] = useState<FinancialOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportStatus, setExportStatus] = useState('');

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await reportService.getOverview({
        preset,
        startDate: preset === 'custom' ? startDate : undefined,
        endDate: preset === 'custom' ? endDate : undefined,
        month,
        year,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load financial reports.');
    } finally {
      setIsLoading(false);
    }
  }, [preset, startDate, endDate, month, year]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function handleExport(actionName: string, fn: () => Promise<void>) {
    setError('');
    setExportStatus(`Generating ${actionName}...`);
    try {
      await fn();
      setExportStatus(`${actionName} downloaded.`);
      setTimeout(() => setExportStatus(''), 3000);
    } catch (err) {
      setExportStatus('');
      setError(err instanceof Error ? err.message : `Failed to export ${actionName}.`);
    }
  }

  const currentExportFilters = {
    preset,
    startDate: preset === 'custom' ? startDate : undefined,
    endDate: preset === 'custom' ? endDate : undefined,
    month,
    year,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Monthly & Yearly Financial Reports
            </h1>
            <span className="rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-0.5 text-[11px] font-bold text-yellow-400">
              Asia/Kolkata (IST)
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Profit & loss analytics, non-duplicated expense tracking, receivables, payroll dues & PDF/Excel exports.
          </p>
        </div>

        {/* Export Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void handleExport(`Monthly PDF (${data?.filter.month || month})`, () =>
                reportService.exportMonthlyPdf(data?.filter.month || month)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
          >
            <FileText className="h-3.5 w-3.5" />
            Monthly PDF
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExport(`Yearly PDF (${data?.filter.year || year})`, () =>
                reportService.exportYearlyPdf(data?.filter.year || year)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-400/40 bg-zinc-900 px-3.5 py-2 text-xs font-bold text-yellow-400 hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Yearly PDF
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExport('Income Excel', () =>
                reportService.exportIncomeExcel(currentExportFilters)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            Income .xlsx
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExport('Expense Excel', () =>
                reportService.exportExpenseExcel(currentExportFilters)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-rose-400" />
            Expense .xlsx
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExport('Salary Excel', () =>
                reportService.exportSalaryExcel(currentExportFilters)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-sky-400" />
            Salary .xlsx
          </button>
          <button
            type="button"
            onClick={() =>
              void handleExport('Customer Pending Excel', () =>
                reportService.exportCustomerPendingExcel()
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-yellow-400" />
            Customer Pending .xlsx
          </button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {DATE_PRESETS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPreset(item.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                preset === item.key
                  ? 'bg-yellow-400 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-4 border-t border-zinc-800 pt-3">
          {preset === 'custom' && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
                  Start Date (IST)
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
                  End Date (IST)
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
              Monthly Report Focus
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
              Yearly Report Focus
            </label>
            <input
              type="number"
              min={2000}
              max={2100}
              value={year}
              onChange={(e) => setYear(Number(e.target.value || currentYear))}
              className="w-24 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
            />
          </div>

          {data && (
            <p className="ml-auto text-xs text-zinc-400">
              Active Filter Window: <strong className="text-yellow-400">{data.filter.label}</strong>
            </p>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
      {exportStatus && (
        <div className="rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-2.5 text-xs font-semibold text-yellow-300">
          {exportStatus}
        </div>
      )}

      {/* A. Financial Dashboard KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard
          title="Income Received"
          value={formatCurrency(data?.dashboard.totalIncomeReceived ?? 0)}
          subtitle={
            (data?.dashboard.totalRefunds ?? 0) > 0
              ? `After ${formatCurrency(data?.dashboard.totalRefunds ?? 0)} refunds`
              : 'Actual cash received'
          }
          icon={TrendingUp}
          tone="emerald"
          loading={isLoading}
        />
        <StatCard
          title="Business Expenses"
          value={formatCurrency(data?.dashboard.totalBusinessExpenses ?? 0)}
          subtitle="Operating costs (non-salary)"
          icon={Receipt}
          tone="rose"
          loading={isLoading}
        />
        <StatCard
          title="Salary Expenses"
          value={formatCurrency(data?.dashboard.employeeSalaryExpenses ?? 0)}
          subtitle="Actual salaries & advances paid"
          icon={CreditCard}
          tone="amber"
          loading={isLoading}
        />
        <StatCard
          title="Net Profit"
          value={formatCurrency(data?.dashboard.netProfit ?? 0)}
          subtitle={`Outflow: ${formatCurrency(data?.dashboard.totalExpenses ?? 0)}`}
          icon={(data?.dashboard.netProfit ?? 0) >= 0 ? TrendingUp : TrendingDown}
          tone={(data?.dashboard.netProfit ?? 0) >= 0 ? 'yellow' : 'rose'}
          loading={isLoading}
        />
        <StatCard
          title="Pending Customer"
          value={formatCurrency(data?.dashboard.pendingCustomerPayments ?? 0)}
          subtitle={`${data?.customerPendingReport.customersCount ?? 0} customer(s) due`}
          icon={Users}
          tone="slate"
          loading={isLoading}
        />
        <StatCard
          title="Pending Salaries"
          value={formatCurrency(data?.dashboard.pendingEmployeeSalaries ?? 0)}
          subtitle="Earned less paid balance"
          icon={Wallet}
          tone="slate"
          loading={isLoading}
        />
        <StatCard
          title="Repair Jobs"
          value={String(data?.dashboard.totalRepairJobs ?? 0)}
          subtitle={`${data?.dashboard.completedRepairJobs ?? 0} completed`}
          icon={Briefcase}
          tone="navy"
          loading={isLoading}
        />
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { key: 'overview', label: 'Charts & Analytics' },
          { key: 'monthly', label: `Monthly Reports (${data?.monthlyReport.month ?? month})` },
          { key: 'yearly', label: `Yearly Reports (${data?.yearlyReport.year ?? year})` },
          {
            key: 'customer_pending',
            label: `Customer Pending (${data?.customerPendingReport.customersCount ?? 0})`,
          },
          {
            key: 'employee_salary',
            label: `Employee Salaries (${data?.employeeSalaryReport.items.length ?? 0})`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() =>
              setActiveTab(
                tab.key as
                  | 'overview'
                  | 'monthly'
                  | 'yearly'
                  | 'customer_pending'
                  | 'employee_salary'
              )
            }
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === tab.key
                ? 'bg-yellow-400 text-zinc-950'
                : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading || !data ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-10 text-center text-sm text-zinc-400">
          Loading financial analytics...
        </div>
      ) : (
        <>
          {/* TAB 1: D. FINANCIAL CHARTS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Monthly Income vs Expenses */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-yellow-400" />
                    <h3 className="text-sm font-bold text-white">
                      Monthly Income vs Expenses ({data.yearlyReport.year})
                    </h3>
                  </div>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.charts.monthlyIncomeVsExpenses}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="label" stroke="#a1a1aa" fontSize={11} />
                        <YAxis
                          stroke="#a1a1aa"
                          fontSize={11}
                          tickFormatter={(v) => formatCompactCurrency(Number(v))}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#09090b',
                            borderColor: '#3f3f46',
                            borderRadius: '12px',
                            color: '#fafafa',
                          }}
                        />
                        <Legend />
                        <Bar dataKey="income" name="Income Received" fill="#facc15" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="operatingExpenses" name="Operating Exp" fill="#fb7185" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="salaryExpenses" name="Salaries Paid" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Yearly Income vs Expenses */}
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                  <h3 className="mb-4 text-sm font-bold text-white">
                    Yearly Income vs Total Expenses (5-Year Comparison)
                  </h3>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.charts.yearlyIncomeVsExpenses}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="year" stroke="#a1a1aa" fontSize={11} />
                        <YAxis
                          stroke="#a1a1aa"
                          fontSize={11}
                          tickFormatter={(v) => formatCompactCurrency(Number(v))}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#09090b',
                            borderColor: '#3f3f46',
                            borderRadius: '12px',
                            color: '#fafafa',
                          }}
                        />
                        <Legend />
                        <Bar dataKey="income" name="Income Received" fill="#22c55e" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="totalExpenses" name="Total Expenses" fill="#fb7185" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="netProfit" name="Net Profit" fill="#facc15" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Monthly Profit Chart */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                <h3 className="mb-4 text-sm font-bold text-white">
                  Monthly Net Profit Trend ({data.yearlyReport.year})
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.charts.monthlyProfitChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                      <XAxis dataKey="label" stroke="#a1a1aa" fontSize={11} />
                      <YAxis
                        stroke="#a1a1aa"
                        fontSize={11}
                        tickFormatter={(v) => formatCompactCurrency(Number(v))}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#09090b',
                          borderColor: '#3f3f46',
                          borderRadius: '12px',
                          color: '#fafafa',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="profit"
                        name="Net Profit"
                        stroke="#facc15"
                        fill="#facc15"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Category & Payment Method Breakdown */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                  <h3 className="mb-4 text-sm font-bold text-white">
                    Expense Category Breakdown ({data.filter.label})
                  </h3>
                  {data.charts.expenseCategoryBreakdown.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      No expenses recorded for this period.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 sm:items-center">
                      <div className="h-52">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={data.charts.expenseCategoryBreakdown}
                              dataKey="amount"
                              nameKey="categoryName"
                              innerRadius={45}
                              outerRadius={78}
                            >
                              {data.charts.expenseCategoryBreakdown.map((_, idx) => (
                                <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#09090b',
                                borderColor: '#3f3f46',
                                borderRadius: '12px',
                                color: '#fafafa',
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-2 text-xs">
                        {data.charts.expenseCategoryBreakdown.map((cat, idx) => (
                          <div key={cat.category} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-zinc-300">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                              />
                              {cat.categoryName}
                            </span>
                            <span className="font-semibold text-white">
                              {formatCurrency(cat.amount)} ({cat.percentage}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                  <h3 className="mb-4 text-sm font-bold text-white">
                    Income Payment Method Breakdown ({data.filter.label})
                  </h3>
                  {data.charts.paymentMethodBreakdown.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      No income payments received for this period.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 sm:items-center">
                      <div className="h-52">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={data.charts.paymentMethodBreakdown}
                              dataKey="amount"
                              nameKey="paymentMethod"
                              innerRadius={45}
                              outerRadius={78}
                            >
                              {data.charts.paymentMethodBreakdown.map((_, idx) => (
                                <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#09090b',
                                borderColor: '#3f3f46',
                                borderRadius: '12px',
                                color: '#fafafa',
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-2 text-xs">
                        {data.charts.paymentMethodBreakdown.map((pm, idx) => (
                          <div
                            key={pm.paymentMethod}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="flex items-center gap-2 text-zinc-300">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                              />
                              {formatEnumLabel(pm.paymentMethod)}
                            </span>
                            <span className="font-semibold text-white">
                              {formatCurrency(pm.amount)} ({pm.percentage}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: B. MONTHLY REPORTS */}
          {activeTab === 'monthly' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                  <p className="text-xs text-zinc-400">Monthly Income</p>
                  <p className="mt-1 text-xl font-bold text-emerald-400">
                    {formatCurrency(data.monthlyReport.profitAndLoss.income)}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                  <p className="text-xs text-zinc-400">Operating Expenses</p>
                  <p className="mt-1 text-xl font-bold text-rose-400">
                    {formatCurrency(data.monthlyReport.profitAndLoss.operatingExpenses)}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                  <p className="text-xs text-zinc-400">Employee Salaries</p>
                  <p className="mt-1 text-xl font-bold text-amber-300">
                    {formatCurrency(data.monthlyReport.profitAndLoss.salaryExpenses)}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                  <p className="text-xs text-zinc-400">Total Outflow (No Double-Count)</p>
                  <p className="mt-1 text-xl font-bold text-white">
                    {formatCurrency(data.monthlyReport.profitAndLoss.totalExpenses)}
                  </p>
                </div>
                <div className="rounded-2xl border border-yellow-400/30 bg-zinc-900 p-4">
                  <p className="text-xs text-yellow-400">
                    Net Profit ({data.monthlyReport.profitAndLoss.profitMarginPercent}%)
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-yellow-400">
                    {formatCurrency(data.monthlyReport.profitAndLoss.netProfit)}
                  </p>
                </div>
              </div>

              {/* Customer Payments in Selected Month */}
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
                <div className="border-b border-zinc-800 px-5 py-3.5">
                  <h3 className="text-sm font-bold text-white">
                    Monthly Customer Payment Report ({data.monthlyReport.month})
                  </h3>
                </div>
                {data.monthlyReport.customerPayments.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-400">
                    No customer payments received in {data.monthlyReport.month}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                      <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                        <tr>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Phone</th>
                          <th className="px-4 py-3 text-center">Transactions</th>
                          <th className="px-4 py-3 text-right">Net Received</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {data.monthlyReport.customerPayments.map((cp) => (
                          <tr key={cp.customerId}>
                            <td className="px-4 py-3 font-semibold text-white">
                              <span className="text-yellow-400">{cp.customerCode}</span> {cp.name}
                            </td>
                            <td className="px-4 py-3 text-zinc-300">{cp.phone}</td>
                            <td className="px-4 py-3 text-center text-zinc-300">{cp.count}</td>
                            <td className="px-4 py-3 text-right font-bold text-emerald-400">
                              {formatCurrency(cp.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Monthly Income & Expense Transactions */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
                  <div className="border-b border-zinc-800 px-5 py-3.5">
                    <h3 className="text-sm font-bold text-white">
                      Monthly Income Entries ({data.monthlyReport.incomeItems.length})
                    </h3>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    <table className="min-w-full divide-y divide-zinc-800 text-left text-xs">
                      <thead className="bg-zinc-950 font-semibold uppercase text-zinc-400">
                        <tr>
                          <th className="px-3 py-2.5">Receipt</th>
                          <th className="px-3 py-2.5">Customer / Date</th>
                          <th className="px-3 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {data.monthlyReport.incomeItems.map((inc) => (
                          <tr key={inc._id}>
                            <td className="px-3 py-2.5 font-semibold text-yellow-400">
                              {inc.receiptNumber}
                              <p className="text-[11px] font-normal text-zinc-500">
                                {formatEnumLabel(inc.paymentMethod)}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-zinc-300">
                              {inc.customerId?.name ?? 'Customer'}
                              <p className="text-[11px] text-zinc-500">
                                {formatDate(inc.paymentDate)}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-emerald-400">
                              {formatCurrency(inc.signedAmount ?? inc.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
                  <div className="border-b border-zinc-800 px-5 py-3.5">
                    <h3 className="text-sm font-bold text-white">
                      Monthly Operating Expenses & Salary Payouts
                    </h3>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    <table className="min-w-full divide-y divide-zinc-800 text-left text-xs">
                      <thead className="bg-zinc-950 font-semibold uppercase text-zinc-400">
                        <tr>
                          <th className="px-3 py-2.5">Ref ID</th>
                          <th className="px-3 py-2.5">Title & Category</th>
                          <th className="px-3 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {data.monthlyReport.expenseItems.map((exp) => (
                          <tr key={exp._id}>
                            <td className="px-3 py-2.5 font-semibold text-rose-400">
                              {exp.expenseId}
                              <p className="text-[11px] font-normal text-zinc-500">
                                {formatDate(exp.expenseDate)}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-zinc-200">
                              {exp.title}
                              <p className="text-[11px] text-zinc-500">{exp.categoryName}</p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-rose-400">
                              {formatCurrency(exp.amount)}
                            </td>
                          </tr>
                        ))}
                        {data.monthlyReport.salaryPayments.map((sal) => (
                          <tr key={sal._id}>
                            <td className="px-3 py-2.5 font-semibold text-amber-300">
                              {sal.paymentId}
                              <p className="text-[11px] font-normal text-zinc-500">
                                {formatDate(sal.paymentDate)}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-zinc-200">
                              {sal.employeeId?.name ?? 'Employee'} ({sal.paymentMonth})
                              <p className="text-[11px] text-zinc-500">
                                Salary ({formatEnumLabel(sal.paymentType)})
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-amber-300">
                              {formatCurrency(sal.netAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: C. YEARLY REPORTS */}
          {activeTab === 'yearly' && (
            <div className="space-y-6">
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
                <div className="border-b border-zinc-800 px-5 py-3.5">
                  <h3 className="text-sm font-bold text-white">
                    Yearly Profit & Loss Month-by-Month ({data.yearlyReport.year})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                    <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                      <tr>
                        <th className="px-4 py-3">Month</th>
                        <th className="px-4 py-3 text-right">Income Received</th>
                        <th className="px-4 py-3 text-right">Operating Exp</th>
                        <th className="px-4 py-3 text-right">Salaries Paid</th>
                        <th className="px-4 py-3 text-right">Total Expenses</th>
                        <th className="px-4 py-3 text-right">Net Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {data.yearlyReport.monthlyBreakdown.map((m) => (
                        <tr key={m.monthKey} className="hover:bg-zinc-950/50">
                          <td className="px-4 py-2.5 font-semibold text-white">
                            {m.label} ({m.monthKey})
                          </td>
                          <td className="px-4 py-2.5 text-right text-emerald-400">
                            {formatCurrency(m.income)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-rose-400">
                            {formatCurrency(m.operatingExpenses)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-amber-300">
                            {formatCurrency(m.salaryExpenses)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-zinc-300">
                            {formatCurrency(m.totalExpenses)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-bold ${
                              m.profit >= 0 ? 'text-yellow-400' : 'text-rose-400'
                            }`}
                          >
                            {formatCurrency(m.profit)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-zinc-950 font-bold">
                        <td className="px-4 py-3 text-yellow-400">
                          TOTAL ({data.yearlyReport.year})
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-400">
                          {formatCurrency(data.yearlyReport.profitAndLoss.income)}
                        </td>
                        <td className="px-4 py-3 text-right text-rose-400">
                          {formatCurrency(data.yearlyReport.profitAndLoss.operatingExpenses)}
                        </td>
                        <td className="px-4 py-3 text-right text-amber-300">
                          {formatCurrency(data.yearlyReport.profitAndLoss.salaryExpenses)}
                        </td>
                        <td className="px-4 py-3 text-right text-white">
                          {formatCurrency(data.yearlyReport.profitAndLoss.totalExpenses)}
                        </td>
                        <td className="px-4 py-3 text-right text-yellow-400">
                          {formatCurrency(data.yearlyReport.profitAndLoss.netProfit)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
                <div className="border-b border-zinc-800 px-5 py-3.5">
                  <h3 className="text-sm font-bold text-white">Multi-Year Business Comparison</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                    <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                      <tr>
                        <th className="px-4 py-3">Year</th>
                        <th className="px-4 py-3 text-center">Repair Jobs</th>
                        <th className="px-4 py-3 text-right">Income</th>
                        <th className="px-4 py-3 text-right">Operating Exp</th>
                        <th className="px-4 py-3 text-right">Salaries Paid</th>
                        <th className="px-4 py-3 text-right">Net Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {data.yearlyReport.yearlyComparison.map((yRow) => (
                        <tr key={yRow.year}>
                          <td className="px-4 py-3 font-bold text-yellow-400">{yRow.year}</td>
                          <td className="px-4 py-3 text-center text-zinc-300">
                            {yRow.repairJobsCount}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-400">
                            {formatCurrency(yRow.income)}
                          </td>
                          <td className="px-4 py-3 text-right text-rose-400">
                            {formatCurrency(yRow.operatingExpenses)}
                          </td>
                          <td className="px-4 py-3 text-right text-amber-300">
                            {formatCurrency(yRow.salaryExpenses)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-white">
                            {formatCurrency(yRow.netProfit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: E. CUSTOMER PENDING REPORT */}
          {activeTab === 'customer_pending' && (
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Customer Outstanding Balances (Bills Less Actual Received Payments)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Total Pending: {formatCurrency(data.customerPendingReport.totalPending)} across{' '}
                    {data.customerPendingReport.customersCount} customer(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleExport('Customer Pending Excel', () =>
                      reportService.exportCustomerPendingExcel()
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Export Excel
                </button>
              </div>
              {data.customerPendingReport.items.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-400">
                  No pending customer balances found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                    <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                      <tr>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3 text-center">Jobs</th>
                        <th className="px-4 py-3 text-right">Total Bill</th>
                        <th className="px-4 py-3 text-right">Payments Received</th>
                        <th className="px-4 py-3 text-right">Pending Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {data.customerPendingReport.items.map((row) => (
                        <tr key={row.customerId} className="hover:bg-zinc-950/50">
                          <td className="px-4 py-3">
                            <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                              {row.customerCode}
                            </span>{' '}
                            <Link
                              to={`/customers/${row.customerId}`}
                              className="font-semibold text-white hover:text-yellow-400"
                            >
                              {row.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{row.phone}</td>
                          <td className="px-4 py-3 text-center text-zinc-300">{row.worksCount}</td>
                          <td className="px-4 py-3 text-right text-zinc-200">
                            {formatCurrency(row.totalBill)}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-400">
                            {formatCurrency(row.totalPaymentsReceived)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-yellow-400">
                            {formatCurrency(row.pendingAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: F. EMPLOYEE SALARY REPORT */}
          {activeTab === 'employee_salary' && (
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Employee Salary Report ({data.filter.label})
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Earned: {formatCurrency(data.employeeSalaryReport.totalEarned)} • Paid:{' '}
                    {formatCurrency(data.employeeSalaryReport.totalPaid)} • Advances:{' '}
                    {formatCurrency(data.employeeSalaryReport.totalAdvances)} • Pending:{' '}
                    {formatCurrency(data.employeeSalaryReport.totalPending)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleExport('Salary Excel', () =>
                      reportService.exportSalaryExcel(currentExportFilters)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Export Excel
                </button>
              </div>
              {data.employeeSalaryReport.items.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-400">
                  No employees found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                    <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                      <tr>
                        <th className="px-4 py-3">Employee</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3 text-right">Salary Earned</th>
                        <th className="px-4 py-3 text-right">Salary Paid</th>
                        <th className="px-4 py-3 text-right">Advance Payments</th>
                        <th className="px-4 py-3 text-right">Pending Salary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80">
                      {data.employeeSalaryReport.items.map((emp) => (
                        <tr key={emp.employeeId} className="hover:bg-zinc-950/50">
                          <td className="px-4 py-3">
                            <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                              {emp.employeeCode}
                            </span>{' '}
                            <Link
                              to={`/employees/${emp.employeeId}`}
                              className="font-semibold text-white hover:text-yellow-400"
                            >
                              {emp.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-400">
                            {formatEnumLabel(emp.salaryType)}
                          </td>
                          <td className="px-4 py-3 text-right text-zinc-200">
                            {formatCurrency(emp.salaryEarned)}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-400">
                            {formatCurrency(emp.salaryPaid)}
                          </td>
                          <td className="px-4 py-3 text-right text-sky-400">
                            {formatCurrency(emp.advancePayments)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-yellow-400">
                            {formatCurrency(emp.pendingSalary)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
