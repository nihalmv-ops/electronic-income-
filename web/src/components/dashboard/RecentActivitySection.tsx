import { CreditCard, Receipt, Users, Wrench } from 'lucide-react';
import type { DashboardSummary } from '../../types/dashboard.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../utils/formatters';

interface RecentActivitySectionProps {
  recentActivity?: DashboardSummary['recentActivity'];
  loading?: boolean;
}

const WORK_STATUS_BADGE: Record<string, string> = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

function ActivitySkeleton({ title }: { title: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <h3 className="text-sm font-bold text-navy-900">{title}</h3>
      <div className="mt-4 space-y-3">
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500">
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
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-navy-700" />
            <h3 className="text-base font-bold text-navy-900">Recent Customers</h3>
          </div>
          <span className="text-xs font-medium text-slate-400">Latest 5</span>
        </div>

        {recentActivity.customers.length === 0 ? (
          <EmptyState message="No customers registered in MongoDB yet." />
        ) : (
          <div className="divide-y divide-slate-100">
            {recentActivity.customers.map((customer) => (
              <div key={customer._id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy-900">{customer.name}</p>
                  <p className="truncate text-xs text-slate-500">{customer.address}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-medium text-slate-700">{customer.phone}</p>
                  <p className="text-[11px] text-slate-400">{formatDate(customer.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Repair Works */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-navy-700" />
            <h3 className="text-base font-bold text-navy-900">Recent Repair Works</h3>
          </div>
          <span className="text-xs font-medium text-slate-400">Latest 5</span>
        </div>

        {recentActivity.works.length === 0 ? (
          <EmptyState message="No repair works recorded in MongoDB yet." />
        ) : (
          <div className="divide-y divide-slate-100">
            {recentActivity.works.map((work) => (
              <div key={work._id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-navy-700">
                      {work.workNumber}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        WORK_STATUS_BADGE[work.status] ?? WORK_STATUS_BADGE.pending
                      }`}
                    >
                      {formatEnumLabel(work.status)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-sm font-semibold text-navy-900">{work.title}</p>
                  <p className="truncate text-xs text-slate-500">{work.customerName}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold text-navy-900">{formatCurrency(work.totalAmount)}</p>
                  <p className="text-[11px] text-slate-500">
                    Paid: {formatCurrency(work.paidAmount)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Payments */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-700" />
            <h3 className="text-base font-bold text-navy-900">Recent Payments</h3>
          </div>
          <span className="text-xs font-medium text-slate-400">Latest 5</span>
        </div>

        {recentActivity.payments.length === 0 ? (
          <EmptyState message="No income payments recorded in MongoDB yet." />
        ) : (
          <div className="divide-y divide-slate-100">
            {recentActivity.payments.map((payment) => (
              <div key={payment._id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-navy-700">
                      {payment.receiptNumber}
                    </span>
                    {payment.workNumber && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {payment.workNumber}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm font-semibold text-navy-900">
                    {payment.customerName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatEnumLabel(payment.paymentMethod)} &bull; {formatDate(payment.paymentDate)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-emerald-700">
                  +{formatCurrency(payment.amount)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Expenses */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-rose-700" />
            <h3 className="text-base font-bold text-navy-900">Recent Expenses</h3>
          </div>
          <span className="text-xs font-medium text-slate-400">Latest 5</span>
        </div>

        {recentActivity.expenses.length === 0 ? (
          <EmptyState message="No business expenses recorded in MongoDB yet." />
        ) : (
          <div className="divide-y divide-slate-100">
            {recentActivity.expenses.map((expense) => (
              <div key={expense._id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy-900">{expense.title}</p>
                  <p className="truncate text-xs text-slate-500">
                    {formatEnumLabel(expense.category)}
                    {expense.vendorName ? ` • ${expense.vendorName}` : ''} &bull;{' '}
                    {formatDate(expense.expenseDate)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-rose-700">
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
