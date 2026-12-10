import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  History,
  MapPin,
  Package,
  Phone,
  Receipt,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { ReceiptPreviewModal } from '../components/income/ReceiptPreviewModal';
import { AssignEmployeesModal } from '../components/works/AssignEmployeesModal';
import { EmployeeWorkHistoryModal } from '../components/works/EmployeeWorkHistoryModal';
import { WorkFormModal } from '../components/works/WorkFormModal';
import { WorkSettlementModal } from '../components/works/WorkSettlementModal';
import { WorkStatusModal } from '../components/works/WorkStatusModal';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import { employeeService } from '../services/employeeService';
import { expenseService } from '../services/expenseService';
import { workService } from '../services/workService';
import type { CustomerListItem } from '../types/customer.types';
import type { WorkExpenseSummaryResponse } from '../types/expense.types';
import type { EmployeeSummary, WorkDetailResponse } from '../types/work.types';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatEnumLabel,
} from '../utils/formatters';

const STATUS_BADGE: Record<string, string> = {
  new: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  pending: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  assigned: 'bg-amber-400/10 text-amber-300 border-amber-400/30',
  in_progress: 'bg-yellow-400/20 text-yellow-300 border-yellow-400/50',
  completed: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  cancelled: 'bg-zinc-800 text-zinc-400 border-zinc-700',
};

const PAYMENT_BADGE: Record<string, string> = {
  paid: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  partial: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  unpaid: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
};

export function WorkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  const [expenseSummary, setExpenseSummary] = useState<WorkExpenseSummaryResponse | null>(null);
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isSettleOpen, setIsSettleOpen] = useState(false);
  const [receiptIncomeId, setReceiptIncomeId] = useState<string | null>(null);
  const [inspectEmployeeId, setInspectEmployeeId] = useState<string | null>(null);
  const [includeStaffWageCost, setIncludeStaffWageCost] = useState(false);
  const [customExtraCost, setCustomExtraCost] = useState('0');

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [response, expRes] = await Promise.all([
        workService.getHistory(id),
        expenseService.getWorkSummary(id).catch(() => null),
      ]);
      setDetail(response);
      setExpenseSummary(expRes);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load repair work details.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    void (async () => {
      try {
        const [custRes, empList] = await Promise.all([
          customerService.list({ status: 'active', limit: 100 }),
          employeeService.list(true),
        ]);
        setCustomers(custRes.items);
        setEmployees(empList);
      } catch {
        // Optional lookup data
      }
    })();
  }, []);

  if (errorMessage && !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/works"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-yellow-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Repair Works
        </Link>
        <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDetail()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const work = detail?.work;
  const payments = detail?.payments ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/works"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-yellow-400 hover:text-yellow-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Repair Works
        </Link>

        {work && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAssignOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Assign Employees
            </button>
            <button
              type="button"
              onClick={() => setIsStatusOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Change Status
            </button>
            <button
              type="button"
              onClick={() => setIsSettleOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-yellow-400/50 bg-yellow-400/15 px-3.5 py-2 text-xs font-bold text-yellow-400 hover:bg-yellow-400/25"
            >
              <Wallet className="h-3.5 w-3.5" />
              Complete Income &amp; Expense
            </button>
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Work
            </button>
          </div>
        )}
      </div>

      {bannerMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-semibold text-emerald-400 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading || !work ? (
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-2xl bg-zinc-900 p-6" />
          <div className="h-56 animate-pulse rounded-2xl bg-zinc-900 p-6" />
        </div>
      ) : (
        <>
          {/* Overview & Customer Information */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-card lg:col-span-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-md bg-yellow-400 px-2.5 py-1 font-mono text-xs font-bold text-zinc-950">
                  {work.workNumber}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    STATUS_BADGE[work.status] ?? STATUS_BADGE.new
                  }`}
                >
                  {work.status === 'pending' ? 'New' : formatEnumLabel(work.status)}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    PAYMENT_BADGE[work.paymentStatus]
                  }`}
                >
                  Payment: {formatEnumLabel(work.paymentStatus)}
                </span>
                <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                  {formatEnumLabel(work.serviceType)} &bull; {formatEnumLabel(work.priority)}{' '}
                  Priority
                </span>
              </div>

              <h2 className="mt-3 text-2xl font-bold text-white">{work.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                {work.description || 'No detailed repair description provided.'}
              </p>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-xs text-zinc-300">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                <div>
                  <span className="font-semibold text-white">Service Location: </span>
                  {work.locationAddress}
                </div>
              </div>

              {work.notes && (
                <p className="mt-3 text-xs text-zinc-400">
                  <strong className="text-zinc-200">Internal Notes:</strong> {work.notes}
                </p>
              )}
            </section>

            {/* Customer Card */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-card">
              <h3 className="text-sm font-bold uppercase tracking-wide text-zinc-400">
                Customer Information
              </h3>
              <div className="mt-4 space-y-3">
                <div>
                  <span className="font-mono text-xs font-semibold text-yellow-400">
                    {work.customerId?.customerId}
                  </span>
                  <Link
                    to={`/customers/${work.customerId?._id}`}
                    className="mt-0.5 block text-lg font-bold text-white hover:text-yellow-400 hover:underline"
                  >
                    {work.customerId?.name}
                  </Link>
                </div>
                <p className="flex items-center gap-2 text-sm text-zinc-300">
                  <Phone className="h-4 w-4 text-yellow-400" />
                  {work.customerId?.phone}
                </p>
                {work.customerId?.location && (
                  <p className="flex items-center gap-2 text-sm text-zinc-400">
                    <MapPin className="h-4 w-4 text-yellow-400" />
                    {work.customerId.location}
                  </p>
                )}
                <Link
                  to={`/customers/${work.customerId?._id}`}
                  className="mt-2 inline-block text-xs font-semibold text-yellow-400 hover:underline"
                >
                  Open full customer profile &rarr;
                </Link>
              </div>
            </section>
          </div>

          {/* Dates & Financial Summary */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Date Tracking */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-card">
              <div className="mb-4 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-yellow-400" />
                <h3 className="text-base font-bold text-white">Date &amp; Duration Tracking</h3>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                  <dt className="text-xs text-zinc-400">Registration Date</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {formatDate(work.registrationDate || work.createdAt)}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                  <dt className="text-xs text-zinc-400">Scheduled Date</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {formatDate(work.scheduledDate)}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                  <dt className="text-xs text-zinc-400">Actual Start Date &amp; Time</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {formatDateTime(work.actualStartDate)}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                  <dt className="text-xs text-zinc-400">Completion Date &amp; Time</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {formatDateTime(work.completedDate)}
                  </dd>
                </div>
                <div className="rounded-lg border border-yellow-400/25 bg-yellow-400/10 p-3 sm:col-span-2">
                  <dt className="text-xs text-yellow-300">Working Days</dt>
                  <dd className="mt-0.5 text-base font-bold text-yellow-400">
                    {work.workingDays ?? 0} day(s)
                  </dd>
                </div>
              </dl>
            </section>

            {/* Billing Breakdown */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-card">
              <div className="mb-4 flex items-center gap-2">
                <Wrench className="h-4 w-4 text-yellow-400" />
                <h3 className="text-base font-bold text-white">Charges &amp; Billing Summary</h3>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-zinc-400">
                  <span>Business Material Cost (Internal)</span>
                  <span>{formatCurrency(work.materialCost)}</span>
                </div>
                <div className="flex justify-between text-zinc-200">
                  <span>Customer Material Charge</span>
                  <span className="font-semibold">
                    {formatCurrency(work.materialCustomerCharge)}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-200">
                  <span>Labour Charge</span>
                  <span className="font-semibold">{formatCurrency(work.laborCharge)}</span>
                </div>
                <div className="flex justify-between text-zinc-200">
                  <span>Other Charges</span>
                  <span className="font-semibold">{formatCurrency(work.otherCharges)}</span>
                </div>
                {work.discount > 0 && (
                  <div className="flex justify-between text-rose-400">
                    <span>Discount</span>
                    <span>-{formatCurrency(work.discount)}</span>
                  </div>
                )}

                <div className="flex justify-between border-t border-zinc-800 pt-2.5 text-base font-bold text-yellow-400">
                  <span>Total Customer Bill</span>
                  <span>{formatCurrency(work.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>Amount Received</span>
                  <span className="font-semibold">{formatCurrency(work.paidAmount)}</span>
                </div>
                <div className="flex justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 font-bold text-amber-300">
                  <span>Outstanding Balance</span>
                  <span>{formatCurrency(work.balanceAmount)}</span>
                </div>
              </div>
            </section>
          </div>

          {/* Per-Work Profit Calculation & Margin Breakdown */}
          {work.profitSummary && (() => {
            const p = work.profitSummary;
            const extraAdj = Math.max(0, Number(customExtraCost || 0) || 0);
            const staffDed = includeStaffWageCost ? p.estimatedStaffCost : 0;
            const effectiveTotalCost = p.reconciledDirectCost + staffDed + extraAdj;
            const calcBilledProfit = p.totalCustomerBill - effectiveTotalCost;
            const calcRealizedProfit = p.cashReceived - effectiveTotalCost;
            const calcMargin =
              p.totalCustomerBill > 0
                ? Math.round((calcBilledProfit / p.totalCustomerBill) * 1000) / 10
                : 0;

            return (
              <section
                id="profit-calculation"
                className="rounded-2xl border border-yellow-400/35 bg-zinc-900 p-6 shadow-card"
              >
                <div className="flex flex-col gap-3 border-b border-zinc-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950">
                      <Calculator className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          Work Profit Calculation
                        </h3>
                        {work.status === 'completed' && (
                          <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                            Completed Job Final Profit
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400">
                        Compares customer billing &amp; actual cash received against reconciled material &amp; linked expenses.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50">
                      <input
                        type="checkbox"
                        checked={includeStaffWageCost}
                        onChange={(e) => setIncludeStaffWageCost(e.target.checked)}
                        className="h-3.5 w-3.5 accent-yellow-400"
                      />
                      Deduct Est. Staff Wage ({formatCurrency(p.estimatedStaffCost)})
                    </label>
                    <div className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs">
                      <span className="text-zinc-400">Extra Cost:</span>
                      <input
                        type="number"
                        min={0}
                        value={customExtraCost}
                        onChange={(e) => setCustomExtraCost(e.target.value)}
                        className="w-20 bg-transparent font-semibold text-yellow-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                    <p className="text-xs text-zinc-400">Total Customer Bill</p>
                    <p className="mt-1 text-xl font-bold text-white">
                      {formatCurrency(p.totalCustomerBill)}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Mat Charge: {formatCurrency(work.materialCustomerCharge)} • Labour/Other:{' '}
                      {formatCurrency(p.serviceAndOtherRevenue)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                    <p className="text-xs text-zinc-400">Total Reconciled Cost</p>
                    <p className="mt-1 text-xl font-bold text-rose-400">
                      {formatCurrency(effectiveTotalCost)}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Mat Cost: {formatCurrency(p.effectiveMaterialCost)} • Linked Exp:{' '}
                      {formatCurrency(p.linkedOtherExpenses)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-yellow-400/35 bg-zinc-950 p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-yellow-400">Billed Job Profit</p>
                      <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-[10px] font-bold text-yellow-400">
                        {calcMargin}% margin
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-xl font-extrabold ${
                        calcBilledProfit >= 0 ? 'text-yellow-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(calcBilledProfit)}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Material Markup Profit: {formatCurrency(p.materialProfit)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-500/30 bg-zinc-950 p-4">
                    <div className="flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                      <p className="text-xs font-semibold text-emerald-300">
                        Realized Cash Profit
                      </p>
                    </div>
                    <p
                      className={`mt-1 text-xl font-extrabold ${
                        calcRealizedProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatCurrency(calcRealizedProfit)}
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-400">
                      Cash In ({formatCurrency(p.cashReceived)}) less Cost
                      {p.outstandingBalance > 0
                        ? ` • ${formatCurrency(p.outstandingBalance)} due`
                        : ' • Fully settled'}
                    </p>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Assigned Employees & Assignment History */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-yellow-400" />
                <h3 className="text-base font-bold text-white">
                  Assigned Employees &amp; Working History
                </h3>
              </div>
              <span className="text-xs text-zinc-400">
                Click any employee to view all jobs assigned to them
              </span>
            </div>

            {work.assignedEmployeeIds.length === 0 && work.assignmentHistory.length === 0 ? (
              <p className="text-sm text-zinc-400">No employees assigned to this repair job yet.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {work.assignedEmployeeIds.map((emp) => (
                    <button
                      key={emp._id}
                      type="button"
                      onClick={() => setInspectEmployeeId(emp._id)}
                      className="inline-flex items-center gap-2 rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-3 py-1.5 text-xs font-semibold text-yellow-300 hover:bg-yellow-400/20"
                    >
                      <span className="text-white">{emp.name}</span>
                      <span className="font-mono text-[11px] text-yellow-400">
                        ({emp.employeeCode})
                      </span>
                    </button>
                  ))}
                </div>

                {work.assignmentHistory.length > 0 && (
                  <div className="overflow-x-auto border-t border-zinc-800 pt-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                      <History className="h-3.5 w-3.5 text-yellow-400" />
                      Assignment Log
                    </div>
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-zinc-800 text-zinc-400">
                          <th className="py-2 pr-4">Employee</th>
                          <th className="py-2 pr-4">Role</th>
                          <th className="py-2 pr-4">Assigned At</th>
                          <th className="py-2 pr-4">Unassigned At</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800">
                        {work.assignmentHistory.map((entry, idx) => {
                          const empObj =
                            typeof entry.employeeId === 'object' ? entry.employeeId : null;
                          return (
                            <tr key={entry._id ?? idx}>
                              <td className="py-2 pr-4 font-semibold text-yellow-400">
                                {empObj ? (
                                  <button
                                    type="button"
                                    onClick={() => setInspectEmployeeId(empObj._id)}
                                    className="hover:underline"
                                  >
                                    {empObj.name} ({empObj.employeeCode})
                                  </button>
                                ) : (
                                  'Employee'
                                )}
                              </td>
                              <td className="py-2 pr-4 text-zinc-300">
                                {empObj ? formatEnumLabel(empObj.role) : '—'}
                              </td>
                              <td className="py-2 pr-4 text-zinc-400">
                                {formatDateTime(entry.assignedAt)}
                              </td>
                              <td className="py-2 pr-4 text-zinc-400">
                                {formatDateTime(entry.unassignedAt)}
                              </td>
                              <td className="py-2 pr-4">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    entry.isActive
                                      ? 'bg-emerald-500/10 text-emerald-300'
                                      : 'bg-zinc-800 text-zinc-400'
                                  }`}
                                >
                                  {entry.isActive ? 'Active' : 'Removed'}
                                </span>
                              </td>
                              <td className="py-2 text-zinc-400">{entry.notes || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Materials Used */}
          <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-card">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-yellow-400" />
                <h3 className="text-base font-bold text-white">Materials Used</h3>
              </div>
              <span className="text-xs text-zinc-400">
                {work.materials.length} line item(s)
              </span>
            </div>

            {work.materials.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-zinc-400">
                No itemized materials recorded for this work.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase text-zinc-400">
                      <th className="px-6 py-3">Material Name</th>
                      <th className="px-6 py-3 text-right">Quantity</th>
                      <th className="px-6 py-3 text-right">Unit Cost</th>
                      <th className="px-6 py-3 text-right">Total Cost</th>
                      <th className="px-6 py-3 text-right">Customer Charge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {work.materials.map((mat, idx) => (
                      <tr key={mat._id ?? idx}>
                        <td className="px-6 py-3 font-medium text-white">{mat.name}</td>
                        <td className="px-6 py-3 text-right text-zinc-300">{mat.quantity}</td>
                        <td className="px-6 py-3 text-right text-zinc-300">
                          {formatCurrency(mat.unitCost)}
                        </td>
                        <td className="px-6 py-3 text-right text-zinc-400">
                          {formatCurrency(mat.totalCost ?? mat.quantity * mat.unitCost)}
                        </td>
                        <td className="px-6 py-3 text-right font-semibold text-yellow-400">
                          {formatCurrency(mat.customerCharge)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Linked Payments */}
          <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-card">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                <h3 className="text-base font-bold text-white">Payments Received</h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-zinc-400">{payments.length} receipt(s)</span>
                {work.status !== 'cancelled' && work.customerId?._id && (
                  <Link
                    to={`/income?customerId=${work.customerId._id}&workId=${work._id}&add=1`}
                    className="rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                  >
                    + Record Payment
                  </Link>
                )}
              </div>
            </div>

            {payments.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-zinc-400">
                No customer payments recorded against this work yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase text-zinc-400">
                      <th className="px-6 py-3">Receipt #</th>
                      <th className="px-6 py-3">Method</th>
                      <th className="px-6 py-3">Reference</th>
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {payments.map((payment) => (
                      <tr key={payment._id}>
                        <td className="px-6 py-3 font-mono text-xs font-semibold text-yellow-400">
                          {payment.receiptNumber}
                        </td>
                        <td className="px-6 py-3 text-xs text-zinc-300">
                          {formatEnumLabel(payment.paymentMethod)}
                        </td>
                        <td className="px-6 py-3 font-mono text-xs text-zinc-400">
                          {payment.transactionReference || '—'}
                        </td>
                        <td className="px-6 py-3 text-xs text-zinc-400">
                          {formatDate(payment.paymentDate)}
                        </td>
                        <td className="px-6 py-3 text-right font-bold text-emerald-400">
                          +{formatCurrency(payment.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Job-Level Linked Expenses */}
          <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-6 py-4">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-rose-400" />
                <h3 className="text-base font-bold text-white">Job-Level Expense Summary</h3>
              </div>
              <Link
                to={`/expenses?workId=${work._id}&add=1`}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-yellow-400 hover:border-yellow-400/50"
              >
                + Log Expense
              </Link>
            </div>

            {expenseSummary && (
              <div className="grid grid-cols-2 gap-4 border-b border-zinc-800 bg-zinc-950/60 px-6 py-4 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-zinc-400">Est. Work Material</p>
                  <p className="mt-0.5 text-sm font-bold text-white">
                    {formatCurrency(expenseSummary.summary.workEstimatedMaterialCost)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Linked Material Bills</p>
                  <p className="mt-0.5 text-sm font-bold text-yellow-300">
                    {formatCurrency(expenseSummary.summary.linkedMaterialExpenses)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Reconciled Job Cost</p>
                  <p className="mt-0.5 text-sm font-bold text-rose-400">
                    {formatCurrency(expenseSummary.summary.netJobExpenseCost)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Est. Gross Margin</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-400">
                    {formatCurrency(expenseSummary.summary.estimatedGrossMargin)}
                  </p>
                </div>
              </div>
            )}

            {!expenseSummary || expenseSummary.items.length === 0 ? (
              <p className="px-6 py-6 text-center text-sm text-zinc-400">
                No business expenses linked to this repair job yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase text-zinc-400">
                      <th className="px-6 py-3">Expense ID</th>
                      <th className="px-6 py-3">Category</th>
                      <th className="px-6 py-3">Description</th>
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {expenseSummary.items.map((exp) => (
                      <tr key={exp._id}>
                        <td className="px-6 py-3 font-mono text-xs font-semibold text-yellow-400">
                          {exp.expenseId}
                        </td>
                        <td className="px-6 py-3 text-xs text-zinc-300">{exp.categoryName}</td>
                        <td className="px-6 py-3 text-sm text-white">{exp.description}</td>
                        <td className="px-6 py-3 text-xs text-zinc-400">
                          {formatDate(exp.expenseDate)}
                        </td>
                        <td className="px-6 py-3 text-right font-bold text-rose-400">
                          -{formatCurrency(exp.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <WorkFormModal
        isOpen={isEditOpen}
        mode="edit"
        initialWork={work ?? null}
        customers={customers}
        employees={employees}
        onEmployeeCreated={(created) => setEmployees((prev) => [...prev, created])}
        onClose={() => setIsEditOpen(false)}
        onSaved={(updated) => {
          setIsEditOpen(false);
          setBannerMessage(`Updated ${updated.workNumber} successfully.`);
          void loadDetail();
        }}
      />

      <AssignEmployeesModal
        work={isAssignOpen ? work ?? null : null}
        employees={employees}
        onClose={() => setIsAssignOpen(false)}
        onSaved={(updated) => {
          setIsAssignOpen(false);
          setBannerMessage(`Employee assignments updated for ${updated.workNumber}.`);
          void loadDetail();
        }}
      />

      <WorkStatusModal
        work={isStatusOpen ? work ?? null : null}
        onClose={() => setIsStatusOpen(false)}
        onSaved={(updated) => {
          setIsStatusOpen(false);
          setBannerMessage(`Work status updated to ${formatEnumLabel(updated.status)}.`);
          void loadDetail();
        }}
        onRequestSettle={() => setIsSettleOpen(true)}
      />

      <WorkSettlementModal
        work={isSettleOpen ? work ?? null : null}
        onClose={() => setIsSettleOpen(false)}
        onCompleted={(msg, createdIncomeId) => {
          setIsSettleOpen(false);
          setBannerMessage(msg);
          if (createdIncomeId) {
            setReceiptIncomeId(createdIncomeId);
          }
          void loadDetail();
        }}
      />

      <ReceiptPreviewModal
        paymentId={receiptIncomeId}
        onClose={() => setReceiptIncomeId(null)}
      />

      <EmployeeWorkHistoryModal
        employeeId={inspectEmployeeId}
        onClose={() => setInspectEmployeeId(null)}
      />
    </div>
  );
}
