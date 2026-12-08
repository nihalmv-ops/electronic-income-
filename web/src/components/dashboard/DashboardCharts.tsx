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
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
      </div>
      <div className="h-72 w-full animate-pulse rounded-lg bg-zinc-800" />
    </div>
  );
}

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#18181b',
  borderColor: '#3f3f46',
  borderRadius: '0.5rem',
  color: '#fafafa',
  fontSize: '12px',
};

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
        <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">
                Monthly Income vs Expenses ({selectedYear})
              </h3>
              <p className="text-xs text-zinc-400">
                Operating expenses &amp; paid salaries compared against recorded income
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                <YAxis
                  tickFormatter={(value: number) => formatCompactCurrency(value)}
                  tick={{ fontSize: 11, fill: '#a1a1aa' }}
                  width={64}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [formatCurrency(value), name]}
                  contentStyle={DARK_TOOLTIP_STYLE}
                  itemStyle={{ color: '#fafafa' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#d4d4d8' }} />
                <Bar dataKey="income" name="Income" fill="#facc15" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="totalExpensesWithSalaries"
                  name="Expenses & Salaries"
                  fill="#52525b"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Yearly Income vs Expenses */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
          <div className="mb-4">
            <h3 className="text-base font-bold text-white">
              Yearly Income vs Expenses (Last 5 Years)
            </h3>
            <p className="text-xs text-zinc-400">
              Annual revenue vs total business outflow ({selectedYear - 4}–{selectedYear})
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                <YAxis
                  tickFormatter={(value: number) => formatCompactCurrency(value)}
                  tick={{ fontSize: 11, fill: '#a1a1aa' }}
                  width={64}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [formatCurrency(value), name]}
                  contentStyle={DARK_TOOLTIP_STYLE}
                  itemStyle={{ color: '#fafafa' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#d4d4d8' }} />
                <Bar dataKey="income" name="Yearly Income" fill="#eab308" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="totalExpensesWithSalaries"
                  name="Yearly Outflow"
                  fill="#71717a"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Monthly Profit Chart */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              Monthly Net Profit ({selectedYear})
            </h3>
            <p className="text-xs text-zinc-400">
              Net profit per month calculated as Income &minus; (Operating Expenses + Paid Salaries)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-zinc-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-yellow-400" />
              Positive Profit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              Net Loss
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
              <YAxis
                tickFormatter={(value: number) => formatCompactCurrency(value)}
                tick={{ fontSize: 11, fill: '#a1a1aa' }}
                width={64}
              />
              <Tooltip
                formatter={(value: number) => [formatCurrency(value), 'Net Profit']}
                contentStyle={DARK_TOOLTIP_STYLE}
                itemStyle={{ color: '#fafafa' }}
              />
              <ReferenceLine y={0} stroke="#52525b" strokeWidth={1} />
              <Bar dataKey="profit" name="Net Profit" radius={[4, 4, 0, 0]}>
                {monthly.map((entry) => (
                  <Cell
                    key={`profit-${entry.month}`}
                    fill={entry.profit >= 0 ? '#facc15' : '#f43f5e'}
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
