import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import { DeleteConfirmModal } from '../components/common/DeleteConfirmModal';
import { ReceiptPreviewModal } from '../components/income/ReceiptPreviewModal';
import { AssignEmployeesModal } from '../components/works/AssignEmployeesModal';
import { QuickWorkModal } from '../components/works/QuickWorkModal';
import { WorkFormModal } from '../components/works/WorkFormModal';
import { WorkSettlementModal } from '../components/works/WorkSettlementModal';
import { WorkStatusModal } from '../components/works/WorkStatusModal';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import { employeeService } from '../services/employeeService';
import { workService } from '../services/workService';
import type { CustomerListItem } from '../types/customer.types';
import type { EmployeeSummary, ListWorksResponse, WorkRecord } from '../types/work.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../utils/formatters';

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

export function WorksPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
  >('all');
  const [customerIdFilter, setCustomerIdFilter] = useState('');
  const [employeeIdFilter, setEmployeeIdFilter] = useState('');
  const [dateField, setDateField] = useState<'scheduled' | 'registration' | 'completed'>('scheduled');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pendingPaymentsOnly, setPendingPaymentsOnly] = useState(false);
  const [completedOnly, setCompletedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [data, setData] = useState<ListWorksResponse | null>(null);
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingWork, setEditingWork] = useState<WorkRecord | null>(null);
  const [assignTarget, setAssignTarget] = useState<WorkRecord | null>(null);
  const [statusTarget, setStatusTarget] = useState<WorkRecord | null>(null);
  const [settleTarget, setSettleTarget] = useState<WorkRecord | null>(null);
  const [isQuickOpen, setIsQuickOpen] = useState(false);
  const [receiptIncomeId, setReceiptIncomeId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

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
        // Non-blocking
      }
    })();
  }, []);

  const fetchWorks = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await workService.list({
        search: debouncedSearch || undefined,
        status: statusFilter,
        customerId: customerIdFilter || undefined,
        employeeId: employeeIdFilter || undefined,
        dateField,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        pendingPaymentsOnly,
        completedOnly,
        page,
        limit,
      });
      setData(response);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Failed to load repair works.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    debouncedSearch,
    statusFilter,
    customerIdFilter,
    employeeIdFilter,
    dateField,
    dateFrom,
    dateTo,
    pendingPaymentsOnly,
    completedOnly,
    page,
    limit,
  ]);

  useEffect(() => {
    void fetchWorks();
  }, [fetchWorks]);

  function handleDeleteWork(work: WorkRecord) {
    setDeleteTarget(work);
  }

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setCustomerIdFilter('');
    setEmployeeIdFilter('');
    setDateField('scheduled');
    setDateFrom('');
    setDateTo('');
    setPendingPaymentsOnly(false);
    setCompletedOnly(false);
    setPage(1);
  }

  const items = data?.items ?? [];
  const pagination = data?.pagination;
  const summary = data?.summary;
  const hasFilters = Boolean(
    debouncedSearch ||
      statusFilter !== 'all' ||
      customerIdFilter ||
      employeeIdFilter ||
      dateFrom ||
      dateTo ||
      pendingPaymentsOnly ||
      completedOnly
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4 shadow-card">
        <div>
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-yellow-400" />
            <h2 className="text-lg font-bold text-white">Electrical Repair Works</h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Schedule jobs, assign technicians, track materials, and monitor customer billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsQuickOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 shadow-sm hover:bg-yellow-300"
          >
            <Zap className="h-4 w-4" />
            Quick Job + Income/Expense
          </button>
          <button
            type="button"
            onClick={() => {
              setFormMode('create');
              setEditingWork(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <Plus className="h-4 w-4" />
            Full Repair Work
          </button>
        </div>
      </div>

      {/* Summary Status Chips */}
      {summary && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 font-semibold text-white">
            All Jobs: {summary.all}
          </span>
          <span className="rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1 font-semibold text-yellow-300">
            New: {summary.new}
          </span>
          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-semibold text-amber-300">
            Assigned: {summary.assigned}
          </span>
          <span className="rounded-full border border-yellow-400/50 bg-yellow-400/15 px-3 py-1 font-semibold text-yellow-200">
            In Progress: {summary.in_progress}
          </span>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-semibold text-emerald-300">
            Completed: {summary.completed}
          </span>
          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 font-semibold text-rose-300">
            Pending Payments: {summary.pendingPaymentsCount}
          </span>
        </div>
      )}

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

      {/* Completed Works Profit Overview */}
      {data?.summary.completedProfitSummary && (
        <div className="flex flex-col gap-3 rounded-2xl border border-yellow-400/25 bg-zinc-900 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400/15 text-yellow-400">
              <TrendingUp className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                Completed Works Profit Overview ({data.summary.completedProfitSummary.completedCount} jobs)
              </p>
              <p className="text-xs text-zinc-400">
                Billed: {formatCurrency(data.summary.completedProfitSummary.totalBilled)} • Cost:{' '}
                {formatCurrency(data.summary.completedProfitSummary.totalDirectCost)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-zinc-400">Completed Billed Profit: </span>
              <strong className="text-sm text-yellow-400">
                {formatCurrency(data.summary.completedProfitSummary.totalBilledProfit)}
              </strong>
            </div>
            <div>
              <span className="text-zinc-400">Realized Cash Profit: </span>
              <strong className="text-sm text-emerald-400">
                {formatCurrency(data.summary.completedProfitSummary.totalRealizedProfit)}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => {
                setCompletedOnly(true);
                setStatusFilter('completed');
                setPage(1);
              }}
              className="rounded-lg border border-yellow-400/40 bg-zinc-950 px-3 py-1.5 font-semibold text-yellow-400 hover:bg-yellow-400/10"
            >
              Show Completed Only
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-card">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          <div className="relative xl:col-span-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search work ID, title, address, or customer..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-10 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
            />
          </div>

          <div className="xl:col-span-3">
            <select
              value={customerIdFilter}
              onChange={(e) => {
                setCustomerIdFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by customer"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="">All Customers</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.customerId} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-3">
            <select
              value={employeeIdFilter}
              onChange={(e) => {
                setEmployeeIdFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by employee"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="">All Employees</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.employeeCode} — {emp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter);
                setPage(1);
              }}
              aria-label="Filter by work status"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-zinc-800 pt-3 md:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-2">
            <select
              value={dateField}
              onChange={(e) => {
                setDateField(e.target.value as typeof dateField);
                setPage(1);
              }}
              aria-label="Date filter type"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200"
            >
              <option value="scheduled">Scheduled Date</option>
              <option value="registration">Registration Date</option>
              <option value="completed">Completion Date</option>
            </select>
          </div>

          <div className="flex items-center gap-2 xl:col-span-3">
            <span className="text-xs text-zinc-400">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
            />
          </div>

          <div className="flex items-center gap-2 xl:col-span-3">
            <span className="text-xs text-zinc-400">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 xl:col-span-4 xl:justify-end">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50">
              <input
                type="checkbox"
                checked={pendingPaymentsOnly}
                onChange={(e) => {
                  setPendingPaymentsOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded accent-yellow-400"
              />
              Pending Payments
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50">
              <input
                type="checkbox"
                checked={completedOnly}
                onChange={(e) => {
                  setCompletedOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded accent-yellow-400"
              />
              Completed Works
            </label>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-yellow-400 hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-300"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchWorks()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Retry
          </button>
        </div>
      )}

      {/* Works Table & Mobile Cards */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded-lg bg-zinc-800" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Wrench className="mx-auto h-10 w-10 text-zinc-600" />
            <h3 className="mt-3 text-base font-semibold text-white">No repair works found</h3>
            <p className="mt-1 text-sm text-zinc-400">
              {hasFilters
                ? 'Try clearing filters or adjusting your search query.'
                : 'Create your first electrical repair work order to begin tracking.'}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="px-5 py-3.5">Work ID</th>
                    <th className="px-5 py-3.5">Job &amp; Customer</th>
                    <th className="px-5 py-3.5">Assigned Staff</th>
                    <th className="px-5 py-3.5">Dates</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Billing &amp; Balance</th>
                    <th className="px-5 py-3.5 text-right">Work Profit</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {items.map((work) => (
                    <tr key={work._id} className="transition hover:bg-zinc-800/40">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-yellow-400">
                        <Link to={`/works/${work._id}`} className="hover:underline">
                          {work.workNumber}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/works/${work._id}`}
                          className="font-semibold text-white hover:text-yellow-400 hover:underline"
                        >
                          {work.title}
                        </Link>
                        <p className="text-xs text-zinc-400">
                          {work.customerId?.name ?? 'Unknown'} ({work.customerId?.customerId})
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Place: {work.locationAddress}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-zinc-300">
                        {work.assignedEmployeeIds.length === 0 ? (
                          <span className="text-zinc-500">Unassigned</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {work.assignedEmployeeIds.map((emp) => (
                              <span
                                key={emp._id}
                                className="rounded border border-yellow-400/25 bg-yellow-400/10 px-2 py-0.5 text-[11px] font-medium text-yellow-300"
                              >
                                {emp.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-300">
                        <p>Reg: {formatDate(work.registrationDate || work.createdAt)}</p>
                        <p className="text-zinc-500">
                          Sched: {formatDate(work.scheduledDate)}
                          {work.workingDays > 0 ? ` • ${work.workingDays}d` : ''}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[work.status] ?? STATUS_BADGE.new
                          }`}
                        >
                          {work.status === 'pending' ? 'New' : formatEnumLabel(work.status)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <p className="font-bold text-white">{formatCurrency(work.totalAmount)}</p>
                        <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px]">
                          <span className="text-zinc-400">
                            Bal: {formatCurrency(work.balanceAmount)}
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                              PAYMENT_BADGE[work.paymentStatus]
                            }`}
                          >
                            {formatEnumLabel(work.paymentStatus)}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        {work.profitSummary ? (
                          <Link
                            to={`/works/${work._id}#profit-calculation`}
                            title="Open Work Profit Calculation"
                            className="inline-block text-right hover:underline"
                          >
                            <p
                              className={`font-bold ${
                                work.profitSummary.billedProfit >= 0
                                  ? 'text-yellow-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {formatCurrency(work.profitSummary.billedProfit)}
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              Cash:{' '}
                              <span
                                className={
                                  work.profitSummary.realizedProfit >= 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }
                              >
                                {formatCurrency(work.profitSummary.realizedProfit)}
                              </span>{' '}
                              ({work.profitSummary.billedMarginPercent}%)
                            </p>
                          </Link>
                        ) : (
                          <span className="text-xs text-zinc-500">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            to={`/works/${work._id}`}
                            title="View Work History"
                            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:bg-yellow-400/10 hover:text-yellow-400"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setAssignTarget(work)}
                            title="Assign Employees"
                            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:bg-yellow-400/10 hover:text-yellow-400"
                          >
                            <UserCheck className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusTarget(work)}
                            title="Update Work Status"
                            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-400"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSettleTarget(work)}
                            title="Complete Work & Income / Expense"
                            className="rounded-lg border border-yellow-400/40 bg-yellow-400/10 p-1.5 text-yellow-400 hover:bg-yellow-400/20"
                          >
                            <Wallet className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormMode('edit');
                              setEditingWork(work);
                              setIsFormOpen(true);
                            }}
                            title="Edit Work"
                            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:bg-yellow-400/10 hover:text-yellow-400"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWork(work)}
                            title="Delete Work"
                            className="rounded-lg border border-zinc-700 p-1.5 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-zinc-800 lg:hidden">
              {items.map((work) => (
                <div key={work._id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-yellow-400">
                          {work.workNumber}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            STATUS_BADGE[work.status] ?? STATUS_BADGE.new
                          }`}
                        >
                          {work.status === 'pending' ? 'New' : formatEnumLabel(work.status)}
                        </span>
                      </div>
                      <Link
                        to={`/works/${work._id}`}
                        className="mt-1 block text-sm font-bold text-white hover:text-yellow-400 hover:underline"
                      >
                        {work.title}
                      </Link>
                      <p className="text-xs text-zinc-400">{work.customerId?.name}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-white">
                        {formatCurrency(work.totalAmount)}
                      </p>
                      <p className="text-[11px] text-amber-300">
                        Bal: {formatCurrency(work.balanceAmount)}
                      </p>
                      {work.profitSummary && (
                        <p className="text-[11px] font-semibold text-yellow-400">
                          Profit: {formatCurrency(work.profitSummary.billedProfit)} ({work.profitSummary.billedMarginPercent}%)
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to={`/works/${work._id}`}
                      className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-center text-xs font-semibold text-yellow-400"
                    >
                      History
                    </Link>
                    <button
                      type="button"
                      onClick={() => setAssignTarget(work)}
                      className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-zinc-200"
                    >
                      Assign
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusTarget(work)}
                      className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-emerald-400"
                    >
                      Status
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettleTarget(work)}
                      className="flex-1 rounded-lg border border-yellow-400/40 bg-yellow-400/10 py-1.5 text-xs font-bold text-yellow-400"
                    >
                      Income &amp; Exp
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWork(work)}
                      className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                      title="Delete Work"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormMode('edit');
                        setEditingWork(work);
                        setIsFormOpen(true);
                      }}
                      className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-zinc-200"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {pagination && pagination.totalItems > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/60 px-5 py-3 text-xs text-zinc-400">
            <div className="flex items-center gap-3">
              <span>
                Page <strong className="text-yellow-400">{pagination.page}</strong> of{' '}
                <strong className="text-white">{pagination.totalPages}</strong> (
                {pagination.totalItems} work{pagination.totalItems === 1 ? '' : 's'})
              </span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!pagination.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <WorkFormModal
        isOpen={isFormOpen}
        mode={formMode}
        initialWork={editingWork}
        customers={customers}
        employees={employees}
        onEmployeeCreated={(created) => setEmployees((prev) => [...prev, created])}
        onClose={() => setIsFormOpen(false)}
        onSaved={(saved) => {
          setIsFormOpen(false);
          setBannerMessage(
            formMode === 'create'
              ? `Repair work ${saved.workNumber} registered successfully.`
              : `Repair work ${saved.workNumber} updated successfully.`
          );
          void fetchWorks();
        }}
      />

      <AssignEmployeesModal
        work={assignTarget}
        employees={employees}
        onClose={() => setAssignTarget(null)}
        onSaved={(updated) => {
          setAssignTarget(null);
          setBannerMessage(`Updated employee assignments for ${updated.workNumber}.`);
          void fetchWorks();
        }}
      />

      <WorkStatusModal
        work={statusTarget}
        onClose={() => setStatusTarget(null)}
        onSaved={(updated) => {
          setStatusTarget(null);
          setBannerMessage(
            `Updated ${updated.workNumber} status to ${formatEnumLabel(updated.status)}.`
          );
          void fetchWorks();
        }}
        onRequestSettle={(completedWork) => setSettleTarget(completedWork)}
      />

      <WorkSettlementModal
        work={settleTarget}
        onClose={() => setSettleTarget(null)}
        onCompleted={(msg, createdIncomeId) => {
          setSettleTarget(null);
          setBannerMessage(msg);
          if (createdIncomeId) {
            setReceiptIncomeId(createdIncomeId);
          }
          void fetchWorks();
        }}
      />

      <QuickWorkModal
        isOpen={isQuickOpen}
        customers={customers}
        onClose={() => setIsQuickOpen(false)}
        onSaved={(_savedWork, msg) => {
          setBannerMessage(msg);
          void Promise.all([
            fetchWorks(),
            customerService
              .list({ status: 'active', limit: 100 })
              .then((cRes) => setCustomers(cRes.items))
              .catch(() => undefined),
          ]);
        }}
      />

      <ReceiptPreviewModal
        paymentId={receiptIncomeId}
        onClose={() => setReceiptIncomeId(null)}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.workNumber}` : 'Delete Repair Work'}
        description={
          deleteTarget
            ? `Delete repair work ${deleteTarget.workNumber} (${deleteTarget.title})?`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          await workService.delete(deleteTarget._id, force);
          setBannerMessage(`Repair work ${deleteTarget.workNumber} permanently deleted.`);
          await fetchWorks();
        }}
      />
    </div>
  );
}
