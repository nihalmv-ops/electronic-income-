import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  DollarSign,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  UserCog,
  Wallet,
} from 'lucide-react';
import { DashboardCharts } from '../components/dashboard/DashboardCharts';
import { RecentActivitySection } from '../components/dashboard/RecentActivitySection';
import { StatCard } from '../components/dashboard/StatCard';
import { ApiClientError } from '../services/apiClient';
import { dashboardService } from '../services/dashboardService';
import type { DashboardSummary } from '../types/dashboard.types';
import { formatCurrency } from '../utils/formatters';

export function DashboardPage() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const yearOptions = Array.from({ length: 5 }, (_, idx) => currentYear - idx);

  const loadSummary = useCallback(
    async (year: number, background = false) => {
      if (background) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setErrorMessage(null);

      try {
        const data = await dashboardService.getSummary(year);
        setSummary(data);
      } catch (error) {
        if (error instanceof ApiClientError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage('Failed to load dashboard data from the backend API.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadSummary(selectedYear);
  }, [selectedYear, loadSummary]);

  const stats = summary?.stats;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-card">
        <div>
          <h2 className="text-base font-bold text-navy-900">Business Financial Summary</h2>
          <p className="text-xs text-slate-500">
            Live metrics aggregated directly from MongoDB collections
            {summary?.currentMonth ? ` • Payroll Month: ${summary.currentMonth}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="dashboard-year" className="text-xs font-semibold text-slate-600">
              Year:
            </label>
            <select
              id="dashboard-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void loadSummary(selectedYear, true)}
            disabled={isLoading || isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-900 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary(selectedYear)}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* 10 Financial & Operational KPI Cards */}
      <section aria-label="Key Financial Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard
            title="Today's Income"
            value={formatCurrency(stats?.todayIncome ?? 0)}
            subtitle="Payments collected today"
            icon={TrendingUp}
            tone="emerald"
            loading={isLoading}
          />
          <StatCard
            title="Today's Expenses"
            value={formatCurrency(stats?.todayExpenses ?? 0)}
            subtitle="Operating expenses today"
            icon={TrendingDown}
            tone="rose"
            loading={isLoading}
          />
          <StatCard
            title="Monthly Income"
            value={formatCurrency(stats?.monthlyIncome ?? 0)}
            subtitle="Current month revenue"
            icon={DollarSign}
            tone="navy"
            loading={isLoading}
          />
          <StatCard
            title="Monthly Expenses"
            value={formatCurrency(stats?.monthlyExpenses ?? 0)}
            subtitle={
              stats?.monthlySalariesPaid
                ? `+ ${formatCurrency(stats.monthlySalariesPaid)} salaries paid`
                : 'Current month expenses'
            }
            icon={Wallet}
            tone="rose"
            loading={isLoading}
          />
          <StatCard
            title="Yearly Income"
            value={formatCurrency(stats?.yearlyIncome ?? 0)}
            subtitle={`Total revenue in ${selectedYear}`}
            icon={CalendarDays}
            tone="navy"
            loading={isLoading}
          />
          <StatCard
            title="Yearly Expenses"
            value={formatCurrency(stats?.yearlyExpenses ?? 0)}
            subtitle={
              stats?.yearlySalariesPaid
                ? `+ ${formatCurrency(stats.yearlySalariesPaid)} salaries in ${selectedYear}`
                : `Operating expenses in ${selectedYear}`
            }
            icon={TrendingDown}
            tone="rose"
            loading={isLoading}
          />
          <StatCard
            title="Pending Customer Payments"
            value={formatCurrency(stats?.pendingCustomerPayments ?? 0)}
            subtitle={`${stats?.pendingCustomerWorksCount ?? 0} unpaid or partial work(s)`}
            icon={Clock}
            tone="amber"
            loading={isLoading}
          />
          <StatCard
            title="Employee Salary Pending"
            value={formatCurrency(stats?.employeeSalaryPending ?? 0)}
            subtitle={`${stats?.pendingSalaryEmployeesCount ?? 0} unpaid staff for ${
              summary?.currentMonth ?? 'this month'
            }`}
            icon={UserCog}
            tone="amber"
            loading={isLoading}
          />
          <StatCard
            title="Total Completed Works"
            value={String(stats?.totalCompletedWorks ?? 0)}
            subtitle={`Out of ${stats?.totalWorks ?? 0} total repair job(s)`}
            icon={CheckCircle2}
            tone="navy"
            loading={isLoading}
          />
          <StatCard
            title={`Net Profit (${selectedYear})`}
            value={formatCurrency(stats?.netProfit ?? 0)}
            subtitle="Income − (Expenses + Paid Salaries)"
            icon={TrendingUp}
            tone={(stats?.netProfit ?? 0) >= 0 ? 'emerald' : 'rose'}
            loading={isLoading}
          />
        </div>
      </section>

      {/* Financial Charts */}
      <DashboardCharts
        selectedYear={selectedYear}
        monthly={summary?.charts.monthly ?? []}
        yearly={summary?.charts.yearly ?? []}
        loading={isLoading}
      />

      {/* Recent Activity */}
      <section aria-label="Recent Business Activity" className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-navy-900">Recent Activity</h2>
          <p className="text-xs text-slate-500">
            Latest customers, repair jobs, incoming payments, and expenses
          </p>
        </div>
        <RecentActivitySection recentActivity={summary?.recentActivity} loading={isLoading} />
      </section>
    </div>
  );
}
