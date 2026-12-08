import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlyChartPoint, YearlyChartPoint } from '../../types/dashboard.types';
import { formatCompactCurrency, formatCurrency } from '../../utils/formatters';

interface DashboardChartsProps {
  selectedYear: number;
  monthly: MonthlyChartPoint[];
  yearly: YearlyChartPoint[];
  loading?: boolean;
}

function ChartSkeleton({ title }: { title: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-navy-900">{title}</h3>
      </div>
      <div className="h-72 w-full animate-pulse rounded-lg bg-slate-100" />
    </div>
  );
}

export function DashboardCharts({
  selectedYear,
  monthly,
  yearly,
  loading = false,
}: DashboardChartsProps) {
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ChartSkeleton title={`Monthly Income vs Expenses (${selectedYear})`} />
          <ChartSkeleton title="Yearly Income vs Expenses (5-Year Trend)" />
        </div>
        <ChartSkeleton title={`Monthly Net Profit (${selectedYear})`} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Monthly Income vs Expenses */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-navy-900">
                Monthly Income vs Expenses ({selectedYear})
              </h3>
              <p className="text-xs text-slate-500">
                Operating expenses &amp; paid salaries compared against recorded income
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis
                  tickFormatter={(value: number) => formatCompactCurrency(value)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  width={64}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [formatCurrency(value), name]}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Income" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="totalExpensesWithSalaries"
                  name="Expenses & Salaries"
                  fill="#64748b"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Yearly Income vs Expenses */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="mb-4">
            <h3 className="text-base font-bold text-navy-900">
              Yearly Income vs Expenses (Last 5 Years)
            </h3>
            <p className="text-xs text-slate-500">
              Annual revenue vs total business outflow ({selectedYear - 4}–{selectedYear})
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis
                  tickFormatter={(value: number) => formatCompactCurrency(value)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  width={64}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [formatCurrency(value), name]}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    borderColor: '#cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="income" name="Yearly Income" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="totalExpensesWithSalaries"
                  name="Yearly Outflow"
                  fill="#94a3b8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Monthly Profit Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-navy-900">
              Monthly Net Profit ({selectedYear})
            </h3>
            <p className="text-xs text-slate-500">
              Net profit per month calculated as Income &minus; (Operating Expenses + Paid Salaries)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-navy-800" />
              Positive Profit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" />
              Net Loss
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis
                tickFormatter={(value: number) => formatCompactCurrency(value)}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={64}
              />
              <Tooltip
                formatter={(value: number) => [formatCurrency(value), 'Net Profit']}
                contentStyle={{
                  borderRadius: '0.5rem',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                }}
              />
              <ReferenceLine y={0} stroke="#475569" strokeWidth={1} />
              <Bar dataKey="profit" name="Net Profit" radius={[4, 4, 0, 0]}>
                {monthly.map((entry) => (
                  <Cell
                    key={`profit-${entry.month}`}
                    fill={entry.profit >= 0 ? '#1e3a8a' : '#e11d48'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
