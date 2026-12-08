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
  UserCheck,
  Wrench,
} from 'lucide-react';
import { AssignEmployeesModal } from '../components/works/AssignEmployeesModal';
import { WorkFormModal } from '../components/works/WorkFormModal';
import { WorkStatusModal } from '../components/works/WorkStatusModal';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import { employeeService } from '../services/employeeService';
import { workService } from '../services/workService';
import type { CustomerListItem } from '../types/customer.types';
import type { EmployeeSummary, ListWorksResponse, WorkRecord } from '../types/work.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../utils/formatters';

const STATUS_BADGE: Record<string, string> = {
  new: 'bg-sky-50 text-sky-700 border-sky-200',
  pending: 'bg-sky-50 text-sky-700 border-sky-200',
  assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  in_progress: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PAYMENT_BADGE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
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
        // Non-blocking; main works request handles visible error state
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

  async function handleDeleteWork(work: WorkRecord) {
    if (!window.confirm(`Delete repair work ${work.workNumber} (${work.title})?`)) {
      return;
    }
    try {
      await workService.delete(work._id);
      setBannerMessage(`Repair work ${work.workNumber} deleted.`);
      void fetchWorks();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to delete repair work.'
      );
    }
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-card">
        <div>
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-navy-800" />
            <h2 className="text-lg font-bold text-navy-900">Electrical Repair Works</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Schedule jobs, assign technicians, track materials, and monitor customer billing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormMode('create');
            setEditingWork(null);
            setIsFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-navy-900"
        >
          <Plus className="h-4 w-4" />
          New Repair Work
        </button>
      </div>

      {/* Summary Status Chips */}
      {summary && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-navy-900">
            All Jobs: {summary.all}
          </span>
          <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 font-semibold text-sky-800">
            New: {summary.new}
          </span>
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 font-semibold text-indigo-800">
            Assigned: {summary.assigned}
          </span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-semibold text-amber-800">
            In Progress: {summary.in_progress}
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">
            Completed: {summary.completed}
          </span>
          <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-semibold text-rose-800">
            Pending Payments: {summary.pendingPaymentsCount}
          </span>
        </div>
      )}

      {bannerMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          <div className="relative xl:col-span-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search work ID, title, address, or customer..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-3 text-sm focus:border-navy-700 focus:outline-none"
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
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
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
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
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
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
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

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 md:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-2">
            <select
              value={dateField}
              onChange={(e) => {
                setDateField(e.target.value as typeof dateField);
                setPage(1);
              }}
              aria-label="Date filter type"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="scheduled">Scheduled Date</option>
              <option value="registration">Registration Date</option>
              <option value="completed">Completion Date</option>
            </select>
          </div>

          <div className="flex items-center gap-2 xl:col-span-3">
            <span className="text-xs text-slate-500">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700"
            />
          </div>

          <div className="flex items-center gap-2 xl:col-span-3">
            <span className="text-xs text-slate-500">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 xl:col-span-4 xl:justify-end">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={pendingPaymentsOnly}
                onChange={(e) => {
                  setPendingPaymentsOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded text-navy-800"
              />
              Pending Payments
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={completedOnly}
                onChange={(e) => {
                  setCompletedOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-3.5 w-3.5 rounded text-navy-800"
              />
              Completed Works
            </label>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-navy-700 hover:underline"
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
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchWorks()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Works Table & Mobile Cards */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Wrench className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-navy-900">No repair works found</h3>
            <p className="mt-1 text-sm text-slate-500">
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
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3.5">Work ID</th>
                    <th className="px-5 py-3.5">Job &amp; Customer</th>
                    <th className="px-5 py-3.5">Assigned Staff</th>
                    <th className="px-5 py-3.5">Dates</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Billing &amp; Balance</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((work) => (
                    <tr key={work._id} className="transition hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-navy-800">
                        <Link to={`/works/${work._id}`} className="hover:underline">
                          {work.workNumber}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/works/${work._id}`}
                          className="font-semibold text-navy-900 hover:text-navy-700 hover:underline"
                        >
                          {work.title}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {work.customerId?.name ?? 'Unknown'} ({work.customerId?.customerId})
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-700">
                        {work.assignedEmployeeIds.length === 0 ? (
                          <span className="text-slate-400">Unassigned</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {work.assignedEmployeeIds.map((emp) => (
                              <span
                                key={emp._id}
                                className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-medium text-navy-800"
                              >
                                {emp.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-600">
                        <p>Reg: {formatDate(work.registrationDate || work.createdAt)}</p>
                        <p className="text-slate-400">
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
                        <p className="font-bold text-navy-900">{formatCurrency(work.totalAmount)}</p>
                        <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px]">
                          <span className="text-slate-500">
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
                        <div className="inline-flex items-center gap-1">
                          <Link
                            to={`/works/${work._id}`}
                            title="View Work History"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-navy-50 hover:text-navy-800"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setAssignTarget(work)}
                            title="Assign Employees"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-navy-50 hover:text-navy-800"
                          >
                            <UserCheck className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusTarget(work)}
                            title="Update Work Status"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormMode('edit');
                              setEditingWork(work);
                              setIsFormOpen(true);
                            }}
                            title="Edit Work"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-navy-50 hover:text-navy-800"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          {work.paidAmount === 0 && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteWork(work)}
                              title="Delete Work"
                              className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 lg:hidden">
              {items.map((work) => (
                <div key={work._id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-navy-800">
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
                        className="mt-1 block text-sm font-bold text-navy-900 hover:underline"
                      >
                        {work.title}
                      </Link>
                      <p className="text-xs text-slate-500">{work.customerId?.name}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-navy-900">
                        {formatCurrency(work.totalAmount)}
                      </p>
                      <p className="text-[11px] text-amber-700">
                        Bal: {formatCurrency(work.balanceAmount)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to={`/works/${work._id}`}
                      className="flex-1 rounded-lg border border-slate-200 py-1.5 text-center text-xs font-semibold text-navy-800"
                    >
                      History
                    </Link>
                    <button
                      type="button"
                      onClick={() => setAssignTarget(work)}
                      className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Assign
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusTarget(work)}
                      className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-semibold text-emerald-700"
                    >
                      Status
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormMode('edit');
                        setEditingWork(work);
                        setIsFormOpen(true);
                      }}
                      className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-semibold text-slate-700"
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
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            <div className="flex items-center gap-3">
              <span>
                Page <strong className="text-navy-900">{pagination.page}</strong> of{' '}
                <strong className="text-navy-900">{pagination.totalPages}</strong> (
                {pagination.totalItems} work{pagination.totalItems === 1 ? '' : 's'})
              </span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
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
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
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
      />
    </div>
  );
}
