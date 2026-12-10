import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  DollarSign,
  FileText,
  Landmark,
  Plus,
  Printer,
  Search,
  Smartphone,
  Trash2,
  TrendingUp,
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
import { AddPaymentModal } from '../components/income/AddPaymentModal';
import { PaymentDetailModal } from '../components/income/PaymentDetailModal';
import { ReceiptPreviewModal } from '../components/income/ReceiptPreviewModal';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import { incomeService } from '../services/incomeService';
import type { CustomerListItem } from '../types/customer.types';
import type {
  IncomeEntryType,
  IncomeReportResponse,
  IncomeReportType,
  IncomeSummary,
  ListIncomeResponse,
  PaymentMethod,
} from '../types/income.types';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatEnumLabel,
} from '../utils/formatters';

const METHOD_BADGE: Record<string, string> = {
  cash: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  upi: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  bank_transfer: 'bg-amber-400/10 text-amber-300 border-amber-400/30',
  card: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  cheque: 'bg-zinc-800 text-zinc-300 border-zinc-700',
};

const STATUS_BADGE: Record<string, string> = {
  completed: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  partially_refunded: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  refunded: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
};

export function IncomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentYear = new Date().getFullYear();

  const [activeTab, setActiveTab] = useState<'payments' | 'reports'>('payments');
  const [summary, setSummary] = useState<IncomeSummary | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [customerIdFilter, setCustomerIdFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [entryTypeFilter, setEntryTypeFilter] = useState<'all' | IncomeEntryType>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [listData, setListData] = useState<ListIncomeResponse | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(true);

  // Reports state
  const [reportType, setReportType] = useState<IncomeReportType>('monthly');
  const [reportYear, setReportYear] = useState<number>(currentYear);
  const [reportDateFrom, setReportDateFrom] = useState('');
  const [reportDateTo, setReportDateTo] = useState('');
  const [reportMethod, setReportMethod] = useState<'all' | PaymentMethod>('all');
  const [reportData, setReportData] = useState<IncomeReportResponse | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);

  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [preselectCustomer, setPreselectCustomer] = useState<string | undefined>();
  const [preselectWork, setPreselectWork] = useState<string | undefined>();
  const [detailPaymentId, setDetailPaymentId] = useState<string | null>(null);
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ListIncomeResponse['items'][number] | null>(null);

  // Support deep link from WorkDetailPage (?customerId=...&workId=...&add=1)
  useEffect(() => {
    const qCust = searchParams.get('customerId');
    const qWork = searchParams.get('workId');
    const qAdd = searchParams.get('add');
    if (qAdd === '1' && qCust) {
      setPreselectCustomer(qCust);
      setPreselectWork(qWork || undefined);
      setIsAddOpen(true);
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

  useEffect(() => {
    void customerService
      .list({ status: 'active', limit: 100 })
      .then((res) => setCustomers(res.items))
      .catch(() => setCustomers([]));
  }, []);

  const loadSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    try {
      const data = await incomeService.getSummary(currentYear);
      setSummary(data);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load income summary.'
      );
    } finally {
      setIsLoadingSummary(false);
    }
  }, [currentYear]);

  const loadPayments = useCallback(async () => {
    setIsLoadingList(true);
    setErrorMessage(null);
    try {
      const data = await incomeService.list({
        search: debouncedSearch || undefined,
        customerId: customerIdFilter || undefined,
        paymentMethod: methodFilter,
        entryType: entryTypeFilter,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        page,
        limit,
      });
      setListData(data);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load payment records.'
      );
    } finally {
      setIsLoadingList(false);
    }
  }, [
    debouncedSearch,
    customerIdFilter,
    methodFilter,
    entryTypeFilter,
    dateFrom,
    dateTo,
    page,
    limit,
  ]);

  const loadReport = useCallback(async () => {
    setIsLoadingReport(true);
    try {
      const data = await incomeService.getReports({
        type: reportType,
        year: reportYear,
        dateFrom: reportDateFrom || undefined,
        dateTo: reportDateTo || undefined,
        paymentMethod: reportMethod,
      });
      setReportData(data);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to generate income report.'
      );
    } finally {
      setIsLoadingReport(false);
    }
  }, [reportType, reportYear, reportDateFrom, reportDateTo, reportMethod]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (activeTab === 'reports') {
      void loadReport();
    }
  }, [activeTab, loadReport]);

  function refreshAll() {
    void loadSummary();
    void loadPayments();
    if (activeTab === 'reports') {
      void loadReport();
    }
  }

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setCustomerIdFilter('');
    setMethodFilter('all');
    setEntryTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  const items = listData?.items ?? [];
  const pagination = listData?.pagination;
  const hasFilters = Boolean(
    debouncedSearch ||
      customerIdFilter ||
      methodFilter !== 'all' ||
      entryTypeFilter !== 'all' ||
      dateFrom ||
      dateTo
  );

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4 shadow-card">
        <div>
          <div className="flex items-center gap-2.5">
            <TrendingUp className="h-5 w-5 text-yellow-400" />
            <h2 className="text-lg font-bold text-white">Income &amp; Customer Payments</h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Track received instalments, payment methods, printable PDF receipts, and financial
            reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`rounded-md px-3 py-1.5 font-semibold transition ${
                activeTab === 'payments'
                  ? 'bg-yellow-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Payments &amp; Overview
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
              Income Reports
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setPreselectCustomer(undefined);
              setPreselectWork(undefined);
              setIsAddOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300"
          >
            <Plus className="h-4 w-4" />
            Record Payment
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

      {/* 9 Income Dashboard Cards */}
      <section aria-label="Income Dashboard Metrics" className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard
            title="Today's Income"
            value={formatCurrency(summary?.todayIncome ?? 0)}
            icon={TrendingUp}
            tone="emerald"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Weekly Income"
            value={formatCurrency(summary?.weeklyIncome ?? 0)}
            subtitle="Current week (Mon–Sun)"
            icon={CalendarDays}
            tone="yellow"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Monthly Income"
            value={formatCurrency(summary?.monthlyIncome ?? 0)}
            icon={DollarSign}
            tone="yellow"
            loading={isLoadingSummary}
          />
          <StatCard
            title={`Yearly Income (${summary?.selectedYear ?? currentYear})`}
            value={formatCurrency(summary?.yearlyIncome ?? 0)}
            icon={CalendarDays}
            tone="yellow"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Total Received Payments"
            value={formatCurrency(summary?.totalReceivedPayments ?? 0)}
            subtitle={`${summary?.paymentCount ?? 0} payment(s) recorded`}
            icon={CreditCard}
            tone="emerald"
            loading={isLoadingSummary}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Pending Customer Payments"
            value={formatCurrency(summary?.pendingCustomerPayments ?? 0)}
            subtitle={`${summary?.pendingCustomerWorksCount ?? 0} unpaid/partial work(s)`}
            icon={Clock}
            tone="amber"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Cash Income"
            value={formatCurrency(summary?.cashIncome ?? 0)}
            icon={Banknote}
            tone="emerald"
            loading={isLoadingSummary}
          />
          <StatCard
            title="UPI Income"
            value={formatCurrency(summary?.upiIncome ?? 0)}
            icon={Smartphone}
            tone="yellow"
            loading={isLoadingSummary}
          />
          <StatCard
            title="Bank Transfer Income"
            value={formatCurrency(summary?.bankTransferIncome ?? 0)}
            icon={Landmark}
            tone="yellow"
            loading={isLoadingSummary}
          />
        </div>
      </section>

      {activeTab === 'payments' ? (
        <>
          {/* Filters */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-card">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
              <div className="relative xl:col-span-4">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search receipt #, PAY-ID, customer, work #, ref..."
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
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
                >
                  <option value="">All Customers</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.customerId} — {c.name}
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
                </select>
              </div>

              <div className="xl:col-span-3">
                <select
                  value={entryTypeFilter}
                  onChange={(e) => {
                    setEntryTypeFilter(e.target.value as 'all' | IncomeEntryType);
                    setPage(1);
                  }}
                  aria-label="Filter by entry type"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
                >
                  <option value="all">Payments &amp; Refunds</option>
                  <option value="payment">Payments Only</option>
                  <option value="refund">Refunds Only</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
              <div className="flex flex-wrap items-center gap-3">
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

          {/* Payments Table */}
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
            {isLoadingList ? (
              <div className="space-y-3 p-5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="h-12 animate-pulse rounded-lg bg-zinc-800" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <CreditCard className="mx-auto h-10 w-10 text-zinc-600" />
                <h3 className="mt-3 text-base font-semibold text-white">No payment records found</h3>
                <p className="mt-1 text-sm text-zinc-400">
                  Record a customer payment to generate receipts and track income.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="px-5 py-3.5">Receipt / ID</th>
                        <th className="px-5 py-3.5">Customer &amp; Work</th>
                        <th className="px-5 py-3.5">Method &amp; Ref</th>
                        <th className="px-5 py-3.5">Date</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Amount</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {items.map((item) => {
                        const isRefund = item.entryType === 'refund';
                        return (
                          <tr key={item._id} className="hover:bg-zinc-800/40">
                            <td className="whitespace-nowrap px-5 py-3.5">
                              <p className="font-mono text-xs font-bold text-yellow-400">
                                {item.receiptNumber}
                              </p>
                              <p className="font-mono text-[11px] text-zinc-500">
                                {item.paymentId}
                              </p>
                            </td>
                            <td className="px-5 py-3.5">
                              {item.customerId ? (
                                <Link
                                  to={`/customers/${item.customerId._id}`}
                                  className="font-semibold text-white hover:text-yellow-400 hover:underline"
                                >
                                  {item.customerId.name}
                                </Link>
                              ) : (
                                <span className="text-zinc-300">General</span>
                              )}
                              <p className="text-xs text-zinc-400">
                                {item.workId ? (
                                  <Link
                                    to={`/works/${item.workId._id}`}
                                    className="font-mono text-yellow-400/90 hover:underline"
                                  >
                                    {item.workId.workNumber} — {item.workId.title}
                                  </Link>
                                ) : (
                                  formatEnumLabel(item.category)
                                )}
                              </p>
                            </td>
                            <td className="px-5 py-3.5">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  METHOD_BADGE[item.paymentMethod] ?? METHOD_BADGE.cash
                                }`}
                              >
                                {formatEnumLabel(item.paymentMethod)}
                              </span>
                              {item.transactionReference && (
                                <p className="mt-1 font-mono text-[11px] text-zinc-400">
                                  {item.transactionReference}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-400">
                              {formatDate(item.paymentDate)}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                  isRefund
                                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                                    : STATUS_BADGE[item.status] ?? STATUS_BADGE.completed
                                }`}
                              >
                                {isRefund ? 'Refund' : formatEnumLabel(item.status)}
                              </span>
                            </td>
                            <td
                              className={`whitespace-nowrap px-5 py-3.5 text-right font-bold ${
                                isRefund ? 'text-rose-400' : 'text-emerald-400'
                              }`}
                            >
                              {isRefund ? '-' : '+'}
                              {formatCurrency(item.amount)}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setReceiptPaymentId(item._id)}
                                  title="View / Print PDF Receipt"
                                  className="rounded-lg border border-zinc-700 p-1.5 text-yellow-400 hover:border-yellow-400/50 hover:bg-yellow-400/10"
                                >
                                  <Printer className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDetailPaymentId(item._id)}
                                  title="Audit Details, Correction & Refund"
                                  className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                                >
                                  <FileText className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  title="Delete Payment Permanently"
                                  className="rounded-lg border border-zinc-700 p-1.5 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-zinc-800 lg:hidden">
                  {items.map((item) => {
                    const isRefund = item.entryType === 'refund';
                    return (
                      <div key={item._id} className="space-y-2.5 p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="font-mono text-xs font-bold text-yellow-400">
                              {item.receiptNumber}
                            </span>
                            <p className="text-sm font-bold text-white">
                              {item.customerId?.name ?? 'General'}
                            </p>
                            <p className="text-xs text-zinc-400">
                              {formatEnumLabel(item.paymentMethod)} &bull;{' '}
                              {formatDate(item.paymentDate)}
                            </p>
                          </div>
                          <p
                            className={`text-sm font-bold ${
                              isRefund ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {isRefund ? '-' : '+'}
                            {formatCurrency(item.amount)}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setReceiptPaymentId(item._id)}
                            className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-yellow-400"
                          >
                            Receipt PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailPaymentId(item._id)}
                            className="flex-1 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-zinc-200"
                          >
                            Details / Refund
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            title="Delete Payment"
                            className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {pagination && pagination.totalItems > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/60 px-5 py-3 text-xs text-zinc-400">
                <div className="flex items-center gap-3">
                  <span>
                    Page <strong className="text-yellow-400">{pagination.page}</strong> of{' '}
                    <strong className="text-white">{pagination.totalPages}</strong> (
                    {pagination.totalItems} record{pagination.totalItems === 1 ? '' : 's'})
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
        /* Income Reports Tab */
        <div className="space-y-6">
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-card">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-400">Report Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as IncomeReportType)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="daily">Daily Income Report</option>
                <option value="weekly">Weekly Income Report</option>
                <option value="monthly">Monthly Income Report</option>
                <option value="yearly">Yearly Income Report</option>
                <option value="custom">Custom Date Range Report</option>
                <option value="payment_method">Payment Method Report</option>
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
              reportType === 'custom' ||
              reportType === 'payment_method') && (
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
              <label className="mb-1 block text-xs font-semibold text-zinc-400">
                Method Filter
              </label>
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
                  title="Transactions"
                  value={String(reportData.totals.totalTransactions)}
                  icon={FileText}
                  tone="yellow"
                />
                <StatCard
                  title="Gross Received"
                  value={formatCurrency(reportData.totals.grossReceived)}
                  icon={TrendingUp}
                  tone="emerald"
                />
                <StatCard
                  title="Refunds"
                  value={formatCurrency(reportData.totals.totalRefunds)}
                  icon={AlertTriangle}
                  tone="rose"
                />
                <StatCard
                  title="Net Income"
                  value={formatCurrency(reportData.totals.netIncome)}
                  icon={DollarSign}
                  tone="yellow"
                />
              </div>

              {reportData.rows.length > 0 && (
                <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 shadow-card">
                  <h3 className="mb-4 text-base font-bold text-white">
                    Income Breakdown Chart ({formatEnumLabel(reportData.type)})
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
                          dataKey="netIncome"
                          name="Net Income"
                          fill="#facc15"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="refunds"
                          name="Refunds"
                          fill="#f43f5e"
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
                        <th className="px-5 py-3">Period / Method</th>
                        <th className="px-5 py-3 text-center">Entries</th>
                        <th className="px-5 py-3 text-right">Cash</th>
                        <th className="px-5 py-3 text-right">UPI</th>
                        <th className="px-5 py-3 text-right">Bank Transfer</th>
                        <th className="px-5 py-3 text-right">Refunds</th>
                        <th className="px-5 py-3 text-right">Net Income</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {reportData.rows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-sm text-zinc-400">
                            No income entries found for this report range.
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
                            <td className="px-5 py-3 text-right text-rose-400">
                              {formatCurrency(row.refunds)}
                            </td>
                            <td className="px-5 py-3 text-right font-bold text-yellow-400">
                              {formatCurrency(row.netIncome)}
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

      <AddPaymentModal
        isOpen={isAddOpen}
        customers={customers}
        preselectedCustomerId={preselectCustomer}
        preselectedWorkId={preselectWork}
        onClose={() => setIsAddOpen(false)}
        onCreated={(payment) => {
          setIsAddOpen(false);
          setBannerMessage(
            `Payment ${payment.receiptNumber} (${formatCurrency(
              payment.amount
            )}) recorded successfully.`
          );
          setReceiptPaymentId(payment._id);
          refreshAll();
        }}
      />

      <ReceiptPreviewModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />

      <PaymentDetailModal
        paymentId={detailPaymentId}
        onClose={() => setDetailPaymentId(null)}
        onUpdated={(msg) => {
          setBannerMessage(msg);
          refreshAll();
        }}
        onOpenReceipt={(id) => {
          setDetailPaymentId(null);
          setReceiptPaymentId(id);
        }}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.receiptNumber}` : 'Delete Payment'}
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.receiptNumber} (${formatCurrency(
                deleteTarget.amount
              )})? Linked work balances will be recalculated if forced.`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          await incomeService.deletePermanent(deleteTarget._id, force);
          setBannerMessage(`Payment ${deleteTarget.receiptNumber} permanently deleted.`);
          refreshAll();
        }}
      />
    </div>
  );
}
