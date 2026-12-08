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
  new: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  assigned: 'bg-amber-400/10 text-amber-300 border-amber-400/30',
  completed: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  in_progress: 'bg-yellow-400/15 text-yellow-300 border-yellow-400/40',
  pending: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/30',
  cancelled: 'bg-zinc-800 text-zinc-400 border-zinc-700',
};

const PAYMENT_STATUS_BADGE: Record<string, string> = {
  paid: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  partial: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  unpaid: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-yellow-400 hover:text-yellow-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
            <span>{profileError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadProfile()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-yellow-400 hover:text-yellow-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Customers
        </Link>

        {customer && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Customer
            </button>
            <button
              type="button"
              onClick={() => setArchiveTarget(customer)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold ${
                customer.isArchived
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-yellow-400 text-zinc-950 hover:bg-yellow-300'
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

      {/* Customer Details Card */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-card">
        {isLoadingProfile || !customer ? (
          <div className="space-y-4">
            <div className="h-7 w-56 animate-pulse rounded bg-zinc-800" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-12 animate-pulse rounded-lg bg-zinc-800" />
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-md bg-yellow-400 px-2.5 py-1 font-mono text-xs font-bold text-zinc-950">
                    {customer.customerId}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      customer.isArchived
                        ? 'border-zinc-700 bg-zinc-800 text-zinc-400'
                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    }`}
                  >
                    {customer.isArchived ? 'Archived' : 'Active'}
                  </span>
                </div>
                <h2 className="mt-2 text-2xl font-bold text-white">{customer.name}</h2>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs font-medium text-zinc-500">Registration Date</p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Calendar className="h-4 w-4 text-yellow-400" />
                  {formatDate(customer.registrationDate || customer.createdAt)}
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                <div>
                  <p className="text-xs font-medium text-zinc-400">Phone Number</p>
                  <p className="text-sm font-semibold text-white">{customer.phone}</p>
                  {customer.alternatePhone && (
                    <p className="text-xs text-zinc-400">Alt: {customer.alternatePhone}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                <div>
                  <p className="text-xs font-medium text-zinc-400">Location &amp; Address</p>
                  <p className="text-sm font-semibold text-white">
                    {customer.location || 'Not specified'}
                  </p>
                  <p className="text-xs text-zinc-400">{customer.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                <div>
                  <p className="text-xs font-medium text-zinc-400">Email</p>
                  <p className="text-sm font-semibold text-white">
                    {customer.email || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 md:col-span-2 lg:col-span-3">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                <div>
                  <p className="text-xs font-medium text-zinc-400">Notes</p>
                  <p className="text-sm text-zinc-300">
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
            tone="yellow"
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
            tone="yellow"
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
      <section className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-yellow-400" />
            <h3 className="text-base font-bold text-white">Repair History</h3>
          </div>
          <span className="text-xs font-medium text-zinc-400">
            {worksPagination?.totalItems ?? 0} total work(s)
          </span>
        </div>

        {isLoadingWorks ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 animate-pulse rounded bg-zinc-800" />
            ))}
          </div>
        ) : works.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-400">
            No repair works recorded for this customer yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase tracking-wider text-zinc-400">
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
              <tbody className="divide-y divide-zinc-800">
                {works.map((work) => (
                  <tr key={work._id} className="hover:bg-zinc-800/40">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-yellow-400">
                      <Link to={`/works/${work._id}`} className="hover:underline">
                        {work.workNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-white">{work.title}</p>
                      <p className="text-xs text-zinc-400">{formatEnumLabel(work.serviceType)}</p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          WORK_STATUS_BADGE[work.status] ?? WORK_STATUS_BADGE.pending
                        }`}
                      >
                        {work.status === 'pending' ? 'New' : formatEnumLabel(work.status)}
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
                    <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-white">
                      {formatCurrency(work.totalAmount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-emerald-400">
                      {formatCurrency(work.paidAmount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-amber-300">
                      {formatCurrency(work.balanceAmount)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-zinc-400">
                      {formatDate(work.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {worksPagination && worksPagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950/60 px-5 py-3 text-xs text-zinc-400">
            <span>
              Page {worksPagination.page} of {worksPagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!worksPagination.hasPrevPage}
                onClick={() => setWorksPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-semibold text-zinc-200 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!worksPagination.hasNextPage}
                onClick={() => setWorksPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-semibold text-zinc-200 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Payment History */}
      <section className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Payment History</h3>
          </div>
          <span className="text-xs font-medium text-zinc-400">
            {paymentsPagination?.totalItems ?? 0} payment(s)
          </span>
        </div>

        {isLoadingPayments ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 animate-pulse rounded bg-zinc-800" />
            ))}
          </div>
        ) : payments.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-zinc-400">
            No payments recorded for this customer yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="px-5 py-3">Receipt #</th>
                  <th className="px-5 py-3">Work Ref</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {payments.map((payment) => (
                  <tr key={payment._id} className="hover:bg-zinc-800/40">
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-yellow-400">
                      {payment.receiptNumber}
                    </td>
                    <td className="px-5 py-3 text-xs text-zinc-300">
                      {payment.workId ? (
                        <span className="font-mono font-semibold text-yellow-400">
                          {payment.workId.workNumber}
                        </span>
                      ) : (
                        'General'
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-zinc-400">
                      {formatEnumLabel(payment.category)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-zinc-400">
                      {formatEnumLabel(payment.paymentMethod)}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-zinc-400">
                      {payment.transactionReference || '—'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-zinc-400">
                      {formatDate(payment.paymentDate)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-bold text-emerald-400">
                      +{formatCurrency(payment.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {paymentsPagination && paymentsPagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950/60 px-5 py-3 text-xs text-zinc-400">
            <span>
              Page {paymentsPagination.page} of {paymentsPagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!paymentsPagination.hasPrevPage}
                onClick={() => setPaymentsPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-semibold text-zinc-200 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!paymentsPagination.hasNextPage}
                onClick={() => setPaymentsPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-semibold text-zinc-200 disabled:opacity-40"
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
