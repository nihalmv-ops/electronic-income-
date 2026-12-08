import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  DollarSign,
  Edit3,
  FileText,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Wallet,
  Wrench,
} from 'lucide-react';
import { ArchiveCustomerModal } from '../components/customers/ArchiveCustomerModal';
import { CustomerFormModal } from '../components/customers/CustomerFormModal';
import { StatCard } from '../components/dashboard/StatCard';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import type {
  CustomerPaymentItem,
  CustomerProfileResponse,
  CustomerRecord,
  CustomerWorkItem,
  PaginationMeta,
} from '../types/customer.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../utils/formatters';

const WORK_STATUS_BADGE: Record<string, string> = {
  new: 'bg-sky-50 text-sky-700 border-sky-200',
  assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  in_progress: 'bg-amber-50 text-amber-700 border-amber-200',
  pending: 'bg-sky-50 text-sky-700 border-sky-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PAYMENT_STATUS_BADGE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();

  const [profile, setProfile] = useState<CustomerProfileResponse | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [works, setWorks] = useState<CustomerWorkItem[]>([]);
  const [worksPagination, setWorksPagination] = useState<PaginationMeta | null>(null);
  const [worksPage, setWorksPage] = useState(1);
  const [isLoadingWorks, setIsLoadingWorks] = useState(true);

  const [payments, setPayments] = useState<CustomerPaymentItem[]>([]);
  const [paymentsPagination, setPaymentsPagination] = useState<PaginationMeta | null>(null);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const [isLoadingPayments, setIsLoadingPayments] = useState(true);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<CustomerRecord | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setIsLoadingProfile(true);
    setProfileError(null);
    try {
      const data = await customerService.getProfile(id);
      setProfile(data);
    } catch (error) {
      setProfileError(
        error instanceof ApiClientError ? error.message : 'Unable to load customer profile.'
      );
    } finally {
      setIsLoadingProfile(false);
    }
  }, [id]);

  const loadWorks = useCallback(async () => {
    if (!id) return;
    setIsLoadingWorks(true);
    try {
      const data = await customerService.getWorks(id, worksPage, 5);
      setWorks(data.items);
      setWorksPagination(data.pagination);
    } finally {
      setIsLoadingWorks(false);
    }
  }, [id, worksPage]);

  const loadPayments = useCallback(async () => {
    if (!id) return;
    setIsLoadingPayments(true);
    try {
      const data = await customerService.getPayments(id, paymentsPage, 5);
      setPayments(data.items);
      setPaymentsPagination(data.pagination);
    } finally {
      setIsLoadingPayments(false);
    }
  }, [id, paymentsPage]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    void loadWorks();
  }, [loadWorks]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setIsArchiving(true);
    try {
      if (archiveTarget.isArchived) {
        const restored = await customerService.restore(archiveTarget._id);
        setBannerMessage(`Customer ${restored.customerId} restored to active status.`);
      } else {
        const archived = await customerService.archive(archiveTarget._id);
        setBannerMessage(
          `Customer ${archived.customerId} archived. Repair and payment history remain intact.`
        );
      }
      setArchiveTarget(null);
      void loadProfile();
    } catch (error) {
      setProfileError(
        error instanceof ApiClientError ? error.message : 'Unable to update archive status.'
      );
      setArchiveTarget(null);
    } finally {
      setIsArchiving(false);
    }
  }

  if (profileError && !profile) {
    return (
      <div className="space-y-4">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <span>{profileError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadProfile()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const customer = profile?.customer;
  const summary = profile?.summary;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>

        {customer && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Customer
            </button>
            <button
              type="button"
              onClick={() => setArchiveTarget(customer)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white ${
                customer.isArchived
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {customer.isArchived ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore Customer
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  Archive Customer
                </>
              )}
            </button>
          </div>
        )}
      </div>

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

      {/* Customer Details Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        {isLoadingProfile || !customer ? (
          <div className="space-y-4">
            <div className="h-7 w-56 animate-pulse rounded bg-slate-200" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-md bg-navy-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                    {customer.customerId}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      customer.isArchived
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {customer.isArchived ? 'Archived' : 'Active'}
                  </span>
                </div>
                <h2 className="mt-2 text-2xl font-bold text-navy-900">{customer.name}</h2>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs font-medium text-slate-400">Registration Date</p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900">
                  <Calendar className="h-4 w-4 text-navy-700" />
                  {formatDate(customer.registrationDate || customer.createdAt)}
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Phone Number</p>
                  <p className="text-sm font-semibold text-navy-900">{customer.phone}</p>
                  {customer.alternatePhone && (
                    <p className="text-xs text-slate-500">Alt: {customer.alternatePhone}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Location &amp; Address</p>
                  <p className="text-sm font-semibold text-navy-900">
                    {customer.location || 'Not specified'}
                  </p>
                  <p className="text-xs text-slate-600">{customer.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Email</p>
                  <p className="text-sm font-semibold text-navy-900">
                    {customer.email || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 md:col-span-2 lg:col-span-3">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Notes</p>
                  <p className="text-sm text-slate-700">
                    {customer.notes || 'No notes recorded for this customer.'}
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 6 Financial & Work Summary Cards */}
      <section aria-label="Customer Financial Summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard
            title="Total Repair Works"
            value={String(summary?.totalWorks ?? 0)}
            icon={Wrench}
            tone="navy"
            loading={isLoadingProfile}
          />
          <StatCard
            title="Completed Works"
            value={String(summary?.completedWorks ?? 0)}
            icon={CheckCircle2}
            tone="emerald"
            loading={isLoadingProfile}
          />
          <StatCard
            title="Pending Works"
            value={String(summary?.pendingWorks ?? 0)}
            icon={Clock}
            tone="amber"
            loading={isLoadingProfile}
          />
          <StatCard
            title="Total Billed"
            value={formatCurrency(summary?.totalBilledAmount ?? 0)}
            icon={DollarSign}
            tone="navy"
            loading={isLoadingProfile}
          />
          <StatCard
            title="Amount Received"
            value={formatCurrency(summary?.totalAmountReceived ?? 0)}
            subtitle={`${summary?.paymentCount ?? 0} payment(s)`}
            icon={Wallet}
            tone="emerald"
            loading={isLoadingProfile}
          />
          <StatCard
            title="Outstanding Balance"
            value={formatCurrency(summary?.outstandingBalance ?? 0)}
            icon={CreditCard}
            tone={(summary?.outstandingBalance ?? 0) > 0 ? 'rose' : 'emerald'}
            loading={isLoadingProfile}
          />
        </div>
      </section>

      {/* Repair History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-navy-800" />
            <h3 className="text-base font-bold text-navy-900">Repair History</h3>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {worksPagination?.totalItems ?? 0} total work(s)
          </span>
        </div>

        {isLoadingWorks ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : works.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No repair works recorded for this customer yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Work #</th>
                  <th className="px-5 py-3">Title &amp; Service</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Payment</th>
                  <th className="px-5 py-3 text-right">Billed</th>
                  <th className="px-5 py-3 text-right">Paid</th>
                  <th className="px-5 py-3 text-right">Balance</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {works.map((work) => (
                  <tr key={work._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-navy-800">
                      <Link to={`/works/${work._id}`} className="hover:underline">
                        {work.workNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{work.title}</p>
                      <p className="text-xs text-slate-500">{formatEnumLabel(work.serviceType)}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          WORK_STATUS_BADGE[work.status] ?? WORK_STATUS_BADGE.pending
                        }`}
                      >
                        {formatEnumLabel(work.status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          PAYMENT_STATUS_BADGE[work.paymentStatus] ?? PAYMENT_STATUS_BADGE.unpaid
                        }`}
                      >
                        {formatEnumLabel(work.paymentStatus)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-navy-900">
                      {formatCurrency(work.totalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-emerald-700">
                      {formatCurrency(work.paidAmount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-amber-700">
                      {formatCurrency(work.balanceAmount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDate(work.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {worksPagination && worksPagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            <span>
              Page {worksPagination.page} of {worksPagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!worksPagination.hasPrevPage}
                onClick={() => setWorksPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!worksPagination.hasNextPage}
                onClick={() => setWorksPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Payment History */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-700" />
            <h3 className="text-base font-bold text-navy-900">Payment History</h3>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {paymentsPagination?.totalItems ?? 0} payment(s)
          </span>
        </div>

        {isLoadingPayments ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : payments.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No payments recorded for this customer yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Receipt #</th>
                  <th className="px-5 py-3">Work Ref</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((payment) => (
                  <tr key={payment._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-navy-800">
                      {payment.receiptNumber}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">
                      {payment.workId ? (
                        <span className="font-mono font-semibold text-navy-700">
                          {payment.workId.workNumber}
                        </span>
                      ) : (
                        'General'
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-600">
                      {formatEnumLabel(payment.category)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-600">
                      {formatEnumLabel(payment.paymentMethod)}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">
                      {payment.transactionReference || '—'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                      {formatDate(payment.paymentDate)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-bold text-emerald-700">
                      +{formatCurrency(payment.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {paymentsPagination && paymentsPagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            <span>
              Page {paymentsPagination.page} of {paymentsPagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!paymentsPagination.hasPrevPage}
                onClick={() => setPaymentsPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!paymentsPagination.hasNextPage}
                onClick={() => setPaymentsPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold disabled:opacity-50"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      <CustomerFormModal
        isOpen={isEditOpen}
        mode="edit"
        initialCustomer={customer ?? null}
        onClose={() => setIsEditOpen(false)}
        onSaved={(updated) => {
          setIsEditOpen(false);
          setBannerMessage(`Customer ${updated.customerId} updated successfully.`);
          void loadProfile();
        }}
      />

      <ArchiveCustomerModal
        customer={archiveTarget}
        isSubmitting={isArchiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />
    </div>
  );
}
