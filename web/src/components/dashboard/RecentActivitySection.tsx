import { CreditCard, Receipt, Users, Wrench } from 'lucide-react';
import type { DashboardSummary } from '../../types/dashboard.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../utils/formatters';

interface RecentActivitySectionProps {
  recentActivity?: DashboardSummary['recentActivity'];
  loading?: boolean;
}

const WORK_STATUS_BADGE: Record<string, string> = {
  new: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  assigned: 'bg-amber-400/10 text-amber-300 border-amber-400/30',
  completed: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  in_progress: 'bg-yellow-400/15 text-yellow-300 border-yellow-400/40',
  pending: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  cancelled: 'bg-zinc-800 text-zinc-400 border-zinc-700',
};

function ActivitySkeleton({ title }: { title: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
      <h3 className="text-sm font-bold text-white">{title}</h3>
      <div className="mt-4 space-y-3">
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-12 animate-pulse rounded-lg bg-zinc-800" />
        ))}
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950/60 px-4 py-8 text-center text-xs text-zinc-500">
      {message}
    </div>
  );
}

export function RecentActivitySection({ recentActivity, loading = false }: RecentActivitySectionProps) {
  if (loading || !recentActivity) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivitySkeleton title="Recent Customers" />
        <ActivitySkeleton title="Recent Repair Works" />
        <ActivitySkeleton title="Recent Payments" />
        <ActivitySkeleton title="Recent Expenses" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Recent Customers */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-yellow-400" />
            <h3 className="text-base font-bold text-white">Recent Customers</h3>
          </div>
          <span className="text-xs font-medium text-zinc-500">Latest 5</span>
        </div>

        {recentActivity.customers.length === 0 ? (
          <EmptyState message="No customers registered in MongoDB yet." />
        ) : (
          <div className="divide-y divide-zinc-800">
            {recentActivity.customers.map((customer) => (
              <div
                key={customer._id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{customer.name}</p>
                  <p className="truncate text-xs text-zinc-400">{customer.address}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-medium text-yellow-400">{customer.phone}</p>
                  <p className="text-[11px] text-zinc-500">{formatDate(customer.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Repair Works */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-yellow-400" />
            <h3 className="text-base font-bold text-white">Recent Repair Works</h3>
          </div>
          <span className="text-xs font-medium text-zinc-500">Latest 5</span>
        </div>

        {recentActivity.works.length === 0 ? (
          <EmptyState message="No repair works recorded in MongoDB yet." />
        ) : (
          <div className="divide-y divide-zinc-800">
            {recentActivity.works.map((work) => (
              <div
                key={work._id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-yellow-400">
                      {work.workNumber}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        WORK_STATUS_BADGE[work.status] ?? WORK_STATUS_BADGE.pending
                      }`}
                    >
                      {work.status === 'pending' ? 'New' : formatEnumLabel(work.status)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-sm font-semibold text-white">{work.title}</p>
                  <p className="truncate text-xs text-zinc-400">{work.customerName}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold text-white">{formatCurrency(work.totalAmount)}</p>
                  <p className="text-[11px] text-zinc-400">
                    Paid: {formatCurrency(work.paidAmount)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Payments */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Recent Payments</h3>
          </div>
          <span className="text-xs font-medium text-zinc-500">Latest 5</span>
        </div>

        {recentActivity.payments.length === 0 ? (
          <EmptyState message="No income payments recorded in MongoDB yet." />
        ) : (
          <div className="divide-y divide-zinc-800">
            {recentActivity.payments.map((payment) => (
              <div
                key={payment._id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-yellow-400">
                      {payment.receiptNumber}
                    </span>
                    {payment.workNumber && (
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        {payment.workNumber}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm font-semibold text-white">
                    {payment.customerName}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {formatEnumLabel(payment.paymentMethod)} &bull; {formatDate(payment.paymentDate)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-emerald-400">
                  +{formatCurrency(payment.amount)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Expenses */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-rose-400" />
            <h3 className="text-base font-bold text-white">Recent Expenses</h3>
          </div>
          <span className="text-xs font-medium text-zinc-500">Latest 5</span>
        </div>

        {recentActivity.expenses.length === 0 ? (
          <EmptyState message="No business expenses recorded in MongoDB yet." />
        ) : (
          <div className="divide-y divide-zinc-800">
            {recentActivity.expenses.map((expense) => (
              <div
                key={expense._id}
                className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{expense.title}</p>
                  <p className="truncate text-xs text-zinc-400">
                    {formatEnumLabel(expense.category)}
                    {expense.vendorName ? ` • ${expense.vendorName}` : ''} &bull;{' '}
                    {formatDate(expense.expenseDate)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-rose-400">
                  -{formatCurrency(expense.amount)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
