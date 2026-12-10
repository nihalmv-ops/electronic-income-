import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Paperclip,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { DeleteConfirmModal } from '../components/common/DeleteConfirmModal';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatCard } from '../components/dashboard/StatCard';
import { CategoryManagerModal } from '../components/expenses/CategoryManagerModal';
import { ExpenseDetailModal } from '../components/expenses/ExpenseDetailModal';
import { ExpenseFormModal } from '../components/expenses/ExpenseFormModal';
import { ApiClientError } from '../services/apiClient';
import { expenseService } from '../services/expenseService';
import { workService } from '../services/workService';
import type {
  ExpenseCategoryItem,
  ExpenseRecord,
  ExpenseReportResponse,
  ExpenseReportType,
  ExpenseSummary,
  ListExpensesResponse,
} from '../types/expense.types';
import type { PaymentMethod } from '../types/income.types';
import type { WorkRecord } from '../types/work.types';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatEnumLabel,
} from '../utils/formatters';

export function ExpensesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentYear = new Date().getFullYear();

  const [activeTab, setActiveTab] = useState<'expenses' | 'reports'>('expenses');
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);

  const [categories, setCategories] = useState<ExpenseCategoryItem[]>([]);
  const [works, setWorks] = useState<WorkRecord[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [workFilter, setWorkFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [listData, setListData] = useState<ListExpensesResponse | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);

  // Reports
  const [reportType, setReportType] = useState<ExpenseReportType>('monthly');
  const [reportYear, setReportYear] = useState<number>(currentYear);
  const [reportCategory, setReportCategory] = useState('all');
  const [reportMethod, setReportMethod] = useState<'all' | PaymentMethod>('all');
  const [reportDateFrom, setReportDateFrom] = useState('');
  const [reportDateTo, setReportDateTo] = useState('');
  const [reportData, setReportData] = useState<ExpenseReportResponse | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [preselectWorkId, setPreselectWorkId] = useState<string | undefined>();
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [detailExpenseId, setDetailExpenseId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);

  // Support deep link from WorkDetailPage (?workId=...&add=1)
  useEffect(() => {
    const qWork = searchParams.get('workId');
    const qAdd = searchParams.get('add');
    if (qAdd === '1' && qWork) {
      setPreselectWorkId(qWork);
      setFormMode('create');
      setEditingExpense(null);
      setIsFormOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadLookups = useCallback(async () => {
    try {
      const [catList, workRes] = await Promise.all([
        expenseService.listCategories(false),
        workService.list({ limit: 100 }),
      ]);
      setCategories(catList);
      setWorks(workRes.items);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  const loadSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    try {
      const res = await expenseService.getSummary(currentYear);
      setSummary(res);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load expense summary.'
      );
    } finally {
      setIsLoadingSummary(false);
    }
  }, [currentYear]);

  const loadExpenses = useCallback(async () => {
    setIsLoadingList(true);
    setErrorMessage(null);
    try {
      const res = await expenseService.list({
        search: debouncedSearch || undefined,
        category: categoryFilter,
        paymentMethod: methodFilter,
        workId: workFilter || undefined,
        status: statusFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        limit,
      });
      setListData(res);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load expense records.'
      );
    } finally {
      setIsLoadingList(false);
    }
  }, [
    debouncedSearch,
    categoryFilter,
    methodFilter,
    workFilter,
    statusFilter,
    dateFrom,
    dateTo,
    page,
    limit,
  ]);

  const loadReport = useCallback(async () => {
    setIsLoadingReport(true);
    try {
      const res = await expenseService.getReports({
        type: reportType,
        year: reportYear,
        category: reportCategory,
        paymentMethod: reportMethod,
        dateFrom: reportDateFrom || undefined,
        dateTo: reportDateTo || undefined,
      });
      setReportData(res);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load expense report.'
      );
    } finally {
      setIsLoadingReport(false);
    }
  }, [reportType, reportYear, reportCategory, reportMethod, reportDateFrom, reportDateTo]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    if (activeTab === 'reports') {
      void loadReport();
    }
  }, [activeTab, loadReport]);

  function refreshAll() {
    void loadSummary();
    void loadExpenses();
    if (activeTab === 'reports') {
      void loadReport();
    }
  }

  async function handleQuickArchiveToggle(expense: ExpenseRecord) {
    try {
      if (expense.isArchived) {
        await expenseService.restore(expense._id);
        setBannerMessage(`Expense ${expense.expenseId} restored.`);
      } else {
        await expenseService.archive(expense._id);
        setBannerMessage(`Expense ${expense.expenseId} archived and excluded from reports.`);
      }
      refreshAll();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update archive status.'
      );
    }
  }

  async function handleDownloadReceipt(expense: ExpenseRecord) {
    if (!expense.receiptAttachment) return;
    try {
      const blob = await expenseService.fetchReceiptBlob(expense._id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = expense.receiptAttachment.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setErrorMessage('Failed to download receipt file.');
    }
  }

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setCategoryFilter('all');
    setMethodFilter('all');
    setWorkFilter('');
    setStatusFilter('active');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  const items = listData?.items ?? [];
  const pagination = listData?.pagination;
  const counts = listData?.counts;
  const hasFilters = Boolean(
    debouncedSearch ||
      categoryFilter !== 'all' ||
      methodFilter !== 'all' ||
      workFilter ||
      statusFilter !== 'active' ||
      dateFrom ||
      dateTo
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4 shadow-card">
        <div>
          <div className="flex items-center gap-2.5">
            <Receipt className="h-5 w-5 text-yellow-400" />
            <h2 className="text-lg font-bold text-white">Business Expenses &amp; Receipts</h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Track operating costs, custom categories, job-linked expenses, and verified JPG/PNG/PDF
            receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className={`rounded-md px-3 py-1.5 font-semibold transition ${
                activeTab === 'expenses'
                  ? 'bg-yellow-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Expenses &amp; History
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition ${
                activeTab === 'reports'
                  ? 'bg-yellow-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Expense Reports
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCategoryModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <Tag className="h-3.5 w-3.5" />
            Categories
          </button>

          <button
            type="button"
            onClick={() => {
              setPreselectWorkId(undefined);
              setFormMode('create');
              setEditingExpense(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        </div>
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

      {warningMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <span>{warningMessage}</span>
          <button
            type="button"
            onClick={() => setWarningMessage(null)}
            className="font-semibold text-amber-300 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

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
            onClick={refreshAll}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      )}

      {/* 5 Expense KPI Cards */}
      <section aria-label="Expense Dashboard Summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Today's Expenses"
            value={formatCurrency(summary?.todayExpenses ?? 0)}
            icon={TrendingDown}
            tone="rose"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Weekly Expenses"
            value={formatCurrency(summary?.weeklyExpenses ?? 0)}
            subtitle="Current week (Mon–Sun)"
            icon={CalendarDays}
            tone="rose"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Monthly Expenses"
            value={formatCurrency(summary?.monthlyExpenses ?? 0)}
            icon={Wallet}
            tone="rose"
            loading={isLoadingSummary}
          />
          <StatCard
            title={`Yearly Expenses (${summary?.selectedYear ?? currentYear})`}
            value={formatCurrency(summary?.yearlyExpenses ?? 0)}
            icon={CalendarDays}
            tone="rose"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Total Active Expenses"
            value={formatCurrency(summary?.totalExpenses ?? 0)}
            subtitle={`${summary?.totalCount ?? 0} active expense(s)`}
            icon={Receipt}
            tone="yellow"
            loading={isLoadingSummary}
          />
        </div>
      </section>

      {activeTab === 'expenses' ? (
        <>
          {/* Category Breakdown & Recent Expenses Strip */}
          {summary && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Expense Categories</h3>
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(true)}
                    className="text-xs font-semibold text-yellow-400 hover:underline"
                  >
                    + Custom Category
                  </button>
                </div>
                {summary.categoriesBreakdown.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    {summary.categories.length} active categories configured. No expenses logged yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {summary.categoriesBreakdown.map((cat) => (
                      <button
                        key={cat.category}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat.category);
                          setPage(1);
                        }}
                        className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-left text-xs transition hover:border-yellow-400/50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{cat.name}</p>
                          <p className="text-[11px] text-zinc-500">{cat.count} item(s)</p>
                        </div>
                        <span className="font-bold text-rose-400">
                          {formatCurrency(cat.total)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
                <h3 className="mb-3 text-sm font-bold text-white">Recent Expenses</h3>
                {summary.recentExpenses.length === 0 ? (
                  <p className="text-xs text-zinc-500">No active expenses recorded yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-800">
                    {summary.recentExpenses.map((exp) => (
                      <div
                        key={exp._id}
                        className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{exp.description}</p>
                          <p className="text-zinc-400">
                            {exp.categoryName} &bull; {formatDate(exp.expenseDate)}
                          </p>
                        </div>
                        <span className="shrink-0 font-bold text-rose-400">
                          -{formatCurrency(exp.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Filters */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-card">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
              <div className="relative xl:col-span-4">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search EXP-ID, description, vendor, work #..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-10 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div className="xl:col-span-3">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by category"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="xl:col-span-2">
                <select
                  value={methodFilter}
                  onChange={(e) => {
                    setMethodFilter(e.target.value as 'all' | PaymentMethod);
                    setPage(1);
                  }}
                  aria-label="Filter by payment method"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
                >
                  <option value="all">All Methods</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>

              <div className="xl:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'active' | 'archived' | 'all');
                    setPage(1);
                  }}
                  aria-label="Filter by status"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
                >
                  <option value="active">Active ({counts?.active ?? 0})</option>
                  <option value="archived">Archived ({counts?.archived ?? 0})</option>
                  <option value="all">All ({counts?.all ?? 0})</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={workFilter}
                  onChange={(e) => {
                    setWorkFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by linked work"
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
                >
                  <option value="">All Repair Works</option>
                  {works.map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.workNumber} — {w.title}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-400">From</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-400">To</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                  />
                </div>
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-yellow-400 hover:underline"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Expense History Table */}
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
            {isLoadingList ? (
              <div className="space-y-3 p-5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-12 animate-pulse rounded-lg bg-zinc-800" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Receipt className="mx-auto h-10 w-10 text-zinc-600" />
                <h3 className="mt-3 text-base font-semibold text-white">No expenses found</h3>
                <p className="mt-1 text-sm text-zinc-400">
                  Add a business expense to start tracking costs and receipts.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="px-5 py-3.5">Expense ID</th>
                        <th className="px-5 py-3.5">Category</th>
                        <th className="px-5 py-3.5">Description &amp; Vendor</th>
                        <th className="px-5 py-3.5">Work ID</th>
                        <th className="px-5 py-3.5">Method</th>
                        <th className="px-5 py-3.5">Date</th>
                        <th className="px-5 py-3.5">Receipt</th>
                        <th className="px-5 py-3.5 text-right">Amount</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {items.map((exp) => (
                        <tr key={exp._id} className="hover:bg-zinc-800/40">
                          <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-bold text-yellow-400">
                            {exp.expenseId}
                            {exp.isArchived && (
                              <span className="ml-2 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                                Archived
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-xs font-semibold text-zinc-200">
                            {exp.categoryName}
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-white">{exp.description}</p>
                            {exp.vendorName && (
                              <p className="text-xs text-zinc-400">Vendor: {exp.vendorName}</p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                            {exp.workId ? (
                              <Link
                                to={`/works/${exp.workId._id}`}
                                className="font-mono font-semibold text-yellow-400 hover:underline"
                              >
                                {exp.workId.workNumber}
                              </Link>
                            ) : (
                              <span className="text-zinc-500">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-300">
                            {formatEnumLabel(exp.paymentMethod)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-400">
                            {formatDate(exp.expenseDate)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                            {exp.receiptAttachment ? (
                              <button
                                type="button"
                                onClick={() => void handleDownloadReceipt(exp)}
                                className="inline-flex items-center gap-1 rounded-md border border-yellow-400/30 bg-yellow-400/10 px-2 py-1 text-[11px] font-semibold text-yellow-300 hover:bg-yellow-400/20"
                              >
                                <Download className="h-3 w-3" />
                                File
                              </button>
                            ) : (
                              <span className="text-zinc-500">None</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right font-bold text-rose-400">
                            -{formatCurrency(exp.amount)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailExpenseId(exp._id)}
                                title="View Details, Receipt & Audit"
                                className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setFormMode('edit');
                                  setEditingExpense(exp);
                                  setIsFormOpen(true);
                                }}
                                title="Edit Expense"
                                className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleQuickArchiveToggle(exp)}
                                title={exp.isArchived ? 'Restore Expense' : 'Archive Expense'}
                                className={`rounded-lg border border-zinc-700 p-1.5 ${
                                  exp.isArchived
                                    ? 'text-emerald-400 hover:bg-emerald-500/10'
                                    : 'text-amber-300 hover:bg-amber-500/10'
                                }`}
                              >
                                {exp.isArchived ? (
                                  <RotateCcw className="h-4 w-4" />
                                ) : (
                                  <Archive className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(exp)}
                                title="Delete Expense Permanently"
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
                  {items.map((exp) => (
                    <div key={exp._id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="font-mono text-xs font-bold text-yellow-400">
                            {exp.expenseId}
                          </span>
                          <p className="text-sm font-bold text-white">{exp.description}</p>
                          <p className="text-xs text-zinc-400">
                            {exp.categoryName} &bull; {formatDate(exp.expenseDate)}
                          </p>
                        </div>
                        <p className="text-sm font-bold text-rose-400">
                          -{formatCurrency(exp.amount)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailExpenseId(exp._id)}
                          className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-yellow-400"
                        >
                          Details {exp.receiptAttachment && <Paperclip className="ml-1 inline h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormMode('edit');
                            setEditingExpense(exp);
                            setIsFormOpen(true);
                          }}
                          className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-zinc-200"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exp)}
                          title="Delete Expense Permanently"
                          className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
                    {pagination.totalItems} expense{pagination.totalItems === 1 ? '' : 's'})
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
        </>
      ) : (
        /* Expense Reports Tab */
        <div className="space-y-6">
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-card">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">Report Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ExpenseReportType)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="daily">Daily Expense Report</option>
                <option value="weekly">Weekly Expense Report</option>
                <option value="monthly">Monthly Expense Report</option>
                <option value="yearly">Yearly Expense Report</option>
                <option value="category">Category-wise Expense Report</option>
                <option value="custom">Custom Date Range Report</option>
              </select>
            </div>

            {(reportType === 'monthly' || reportType === 'yearly') && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">Year</label>
                <select
                  value={reportYear}
                  onChange={(e) => setReportYear(Number(e.target.value))}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-yellow-400"
                >
                  {Array.from({ length: 5 }, (_, idx) => currentYear - idx).map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(reportType === 'daily' ||
              reportType === 'weekly' ||
              reportType === 'category' ||
              reportType === 'custom') && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-400">From</label>
                  <input
                    type="date"
                    value={reportDateFrom}
                    onChange={(e) => setReportDateFrom(e.target.value)}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-400">To</label>
                  <input
                    type="date"
                    value={reportDateTo}
                    onChange={(e) => setReportDateTo(e.target.value)}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">Category</label>
              <select
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">Method</label>
              <select
                value={reportMethod}
                onChange={(e) => setReportMethod(e.target.value as 'all' | PaymentMethod)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="all">All Methods</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
          </div>

          {isLoadingReport || !reportData ? (
            <div className="h-72 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard
                  title="Active Entries"
                  value={String(reportData.totals.totalTransactions)}
                  icon={Receipt}
                  tone="yellow"
                />
                <StatCard
                  title="Total Expenses"
                  value={formatCurrency(reportData.totals.totalAmount)}
                  icon={TrendingDown}
                  tone="rose"
                />
                <StatCard
                  title="Cash Paid"
                  value={formatCurrency(reportData.totals.cashTotal)}
                  icon={Wallet}
                  tone="yellow"
                />
                <StatCard
                  title="UPI & Bank"
                  value={formatCurrency(
                    reportData.totals.upiTotal + reportData.totals.bankTransferTotal
                  )}
                  icon={BarChart3}
                  tone="yellow"
                />
              </div>

              {reportData.rows.length > 0 && (
                <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
                  <h3 className="mb-4 text-base font-bold text-white">
                    Expense Breakdown ({formatEnumLabel(reportData.type)})
                  </h3>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={reportData.rows}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#a1a1aa' }} />
                        <YAxis
                          tickFormatter={(v: number) => formatCompactCurrency(v)}
                          tick={{ fontSize: 11, fill: '#a1a1aa' }}
                          width={64}
                        />
                        <Tooltip
                          formatter={(val: number, name: string) => [formatCurrency(val), name]}
                          contentStyle={{
                            backgroundColor: '#18181b',
                            borderColor: '#3f3f46',
                            borderRadius: '0.5rem',
                            color: '#fafafa',
                            fontSize: '12px',
                          }}
                          itemStyle={{ color: '#fafafa' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar
                          dataKey="totalAmount"
                          name="Expenses"
                          fill="#facc15"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              )}

              <section className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase text-zinc-400">
                        <th className="px-5 py-3">Period / Category</th>
                        <th className="px-5 py-3 text-center">Entries</th>
                        <th className="px-5 py-3 text-right">Cash</th>
                        <th className="px-5 py-3 text-right">UPI</th>
                        <th className="px-5 py-3 text-right">Bank Transfer</th>
                        <th className="px-5 py-3 text-right">Total Expense</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {reportData.rows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-400">
                            No active expenses found for this report range.
                          </td>
                        </tr>
                      ) : (
                        reportData.rows.map((row) => (
                          <tr key={row.period} className="hover:bg-zinc-800/40">
                            <td className="px-5 py-3 font-semibold text-white">{row.label}</td>
                            <td className="px-5 py-3 text-center text-zinc-300">{row.count}</td>
                            <td className="px-5 py-3 text-right text-zinc-300">
                              {formatCurrency(row.cash)}
                            </td>
                            <td className="px-5 py-3 text-right text-zinc-300">
                              {formatCurrency(row.upi)}
                            </td>
                            <td className="px-5 py-3 text-right text-zinc-300">
                              {formatCurrency(row.bankTransfer)}
                            </td>
                            <td className="px-5 py-3 text-right font-bold text-rose-400">
                              {formatCurrency(row.totalAmount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      <ExpenseFormModal
        isOpen={isFormOpen}
        mode={formMode}
        initialExpense={editingExpense}
        categories={categories}
        works={works}
        preselectedWorkId={preselectWorkId}
        onOpenCategoryManager={() => setIsCategoryModalOpen(true)}
        onClose={() => setIsFormOpen(false)}
        onSaved={(saved, materialWarning) => {
          setIsFormOpen(false);
          setBannerMessage(
            formMode === 'create'
              ? `Expense ${saved.expenseId} (${formatCurrency(saved.amount)}) recorded.`
              : `Expense ${saved.expenseId} updated.`
          );
          if (materialWarning) {
            setWarningMessage(materialWarning);
          }
          refreshAll();
        }}
      />

      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        onUpdated={() => {
          void loadLookups();
          refreshAll();
        }}
      />

      <ExpenseDetailModal
        expenseId={detailExpenseId}
        onClose={() => setDetailExpenseId(null)}
        onChanged={(msg) => {
          setBannerMessage(msg);
          refreshAll();
        }}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.expenseId}` : 'Delete Expense'}
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.title} (${formatCurrency(deleteTarget.amount)}) and any attached receipt?`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          await expenseService.deletePermanent(deleteTarget._id, force);
          setBannerMessage(`Expense ${deleteTarget.expenseId} permanently deleted.`);
          refreshAll();
        }}
      />
    </div>
  );
}
