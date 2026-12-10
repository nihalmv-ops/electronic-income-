import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Filter,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { DeleteConfirmModal } from '../components/common/DeleteConfirmModal';
import { ArchiveCustomerModal } from '../components/customers/ArchiveCustomerModal';
import { CustomerFormModal } from '../components/customers/CustomerFormModal';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import type {
  CustomerListItem,
  CustomerRecord,
  CustomerStatusFilter,
  ListCustomersResponse,
} from '../types/customer.types';
import { formatCurrency, formatDate } from '../utils/formatters';

export function CustomersPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [statusFilter, setStatusFilter] = useState<CustomerStatusFilter>('active');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [data, setData] = useState<ListCustomersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<CustomerRecord | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchCustomers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await customerService.list({
        search: debouncedSearch || undefined,
        location: selectedLocation || undefined,
        pendingOnly,
        status: statusFilter,
        page,
        limit,
      });
      setData(response);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Failed to load customers. Please check your connection.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, selectedLocation, pendingOnly, statusFilter, page, limit]);

  useEffect(() => {
    void fetchCustomers();
  }, [fetchCustomers]);

  function openCreateModal() {
    setFormMode('create');
    setEditingCustomer(null);
    setIsFormOpen(true);
  }

  function openEditModal(customer: CustomerListItem) {
    setFormMode('edit');
    setEditingCustomer(customer);
    setIsFormOpen(true);
  }

  function handleCustomerSaved(customer: CustomerRecord) {
    setIsFormOpen(false);
    setBannerMessage(
      formMode === 'create'
        ? `Customer ${customer.customerId} (${customer.name}) registered successfully.`
        : `Customer ${customer.customerId} (${customer.name}) updated successfully.`
    );
    void fetchCustomers();
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setIsArchiving(true);
    try {
      if (archiveTarget.isArchived) {
        const restored = await customerService.restore(archiveTarget._id);
        setBannerMessage(`Customer ${restored.customerId} (${restored.name}) restored to active.`);
      } else {
        const archived = await customerService.archive(archiveTarget._id);
        setBannerMessage(
          `Customer ${archived.customerId} (${archived.name}) archived. History preserved.`
        );
      }
      setArchiveTarget(null);
      void fetchCustomers();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update customer archive status.'
      );
      setArchiveTarget(null);
    } finally {
      setIsArchiving(false);
    }
  }

  function resetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedLocation('');
    setPendingOnly(false);
    setStatusFilter('active');
    setPage(1);
  }

  const items = data?.items ?? [];
  const pagination = data?.pagination;
  const counts = data?.filters.counts;
  const locations = data?.filters.locations ?? [];
  const hasActiveFilters = Boolean(
    debouncedSearch || selectedLocation || pendingOnly || statusFilter !== 'active'
  );

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4 shadow-card">
        <div>
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-yellow-400" />
            <h2 className="text-lg font-bold text-white">Customer Directory</h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Register customers manually, monitor pending balances, and inspect full service history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {counts && (
            <div className="hidden items-center gap-2 text-xs sm:flex">
              <span className="rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-1 font-semibold text-yellow-300">
                Active: {counts.active}
              </span>
              <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-1 font-semibold text-zinc-300">
                Archived: {counts.archived}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-yellow-300"
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Success Banner */}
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

      {/* Billing Totals Strip (Total Amount, Paid & Pending Amount) */}
      {data?.filters.totals && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
            <p className="text-xs text-zinc-400">Customer Total Amount</p>
            <p className="mt-0.5 text-lg font-bold text-white">
              {formatCurrency(data.filters.totals.totalBilled)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3">
            <p className="text-xs text-zinc-400">Total Amount Received</p>
            <p className="mt-0.5 text-lg font-bold text-emerald-400">
              {formatCurrency(data.filters.totals.totalPaid)}
            </p>
          </div>
          <div className="rounded-xl border border-yellow-400/30 bg-zinc-900 px-4 py-3">
            <p className="text-xs text-yellow-400">Total Pending Amount</p>
            <p className="mt-0.5 text-lg font-extrabold text-yellow-400">
              {formatCurrency(data.filters.totals.totalPending)}
            </p>
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-card">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
          {/* Search Input */}
          <div className="relative xl:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by customer name, phone, or ID (e.g. CUST-0001)..."
              aria-label="Search customers"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
            />
          </div>

          {/* Location Filter */}
          <div className="relative xl:col-span-3">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <select
              value={selectedLocation}
              onChange={(e) => {
                setSelectedLocation(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by location"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
            >
              <option value="">All Locations</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="relative xl:col-span-2">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as CustomerStatusFilter);
                setPage(1);
              }}
              aria-label="Filter by customer status"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
            >
              <option value="active">Active Only</option>
              <option value="archived">Archived Only</option>
              <option value="all">All Customers</option>
            </select>
          </div>

          {/* Pending Payment Toggle */}
          <div className="flex items-center justify-between gap-2 xl:col-span-2">
            <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50">
              <input
                type="checkbox"
                checked={pendingOnly}
                onChange={(e) => {
                  setPendingOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-zinc-600 accent-yellow-400"
              />
              <span>Pending Dues</span>
            </label>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-3 text-xs">
            <span className="text-zinc-400">
              Showing filtered results ({pagination?.totalItems ?? 0} found)
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-yellow-400 hover:underline"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Error Banner */}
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
            onClick={() => void fetchCustomers()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Retry
          </button>
        </div>
      )}

      {/* Customer Table (Desktop) & Cards (Mobile) */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-card">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-lg bg-zinc-800" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Users className="mx-auto h-10 w-10 text-zinc-600" />
            <h3 className="mt-3 text-base font-semibold text-white">No customers found</h3>
            <p className="mt-1 text-sm text-zinc-400">
              {hasActiveFilters
                ? 'Try clearing or adjusting your search and filter criteria.'
                : 'Register your first electrical service customer to get started.'}
            </p>
            {!hasActiveFilters && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300"
              >
                <Plus className="h-4 w-4" />
                Add Customer
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-950/70 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="px-5 py-3.5">Customer ID</th>
                    <th className="px-5 py-3.5">Customer Name</th>
                    <th className="px-5 py-3.5">Phone Number</th>
                    <th className="px-5 py-3.5">Location</th>
                    <th className="px-5 py-3.5">Reg. Date</th>
                    <th className="px-5 py-3.5 text-center">Works</th>
                    <th className="px-5 py-3.5 text-right">Total Amount</th>
                    <th className="px-5 py-3.5 text-right">Pending Amount</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {items.map((customer) => (
                    <tr key={customer._id} className="transition hover:bg-zinc-800/40">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-yellow-400">
                        {customer.customerId}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/customers/${customer._id}`}
                            className="font-semibold text-white hover:text-yellow-400 hover:underline"
                          >
                            {customer.name}
                          </Link>
                          {customer.isArchived && (
                            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                              Archived
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-zinc-300">
                        {customer.phone}
                      </td>
                      <td className="px-5 py-3.5 text-zinc-400">
                        {customer.location || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-400">
                        {formatDate(customer.registrationDate || customer.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-center font-semibold text-white">
                        {customer.totalWorks}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <p className="font-semibold text-white">
                          {formatCurrency(customer.totalBilled ?? 0)}
                        </p>
                        <p className="text-[11px] text-emerald-400">
                          Paid: {formatCurrency(customer.totalPaid ?? 0)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold">
                        <span
                          className={
                            customer.pendingPayment > 0 ? 'text-yellow-400' : 'text-emerald-400'
                          }
                        >
                          {formatCurrency(customer.pendingPayment)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {customer.pendingPayment > 0 && (
                            <Link
                              to={`/income?customerId=${customer._id}&add=1`}
                              title="Collect Pending Payment"
                              className="rounded-lg border border-yellow-400/40 bg-yellow-400/10 p-1.5 text-yellow-400 transition hover:bg-yellow-400/20"
                            >
                              <Wallet className="h-4 w-4" />
                            </Link>
                          )}
                          <Link
                            to={`/customers/${customer._id}`}
                            title="View customer profile"
                            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 transition hover:border-yellow-400/50 hover:bg-yellow-400/10 hover:text-yellow-400"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(customer)}
                            title="Edit customer"
                            className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 transition hover:border-yellow-400/50 hover:bg-yellow-400/10 hover:text-yellow-400"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setArchiveTarget(customer)}
                            title={customer.isArchived ? 'Restore customer' : 'Archive customer'}
                            className={`rounded-lg border border-zinc-700 p-1.5 transition ${
                              customer.isArchived
                                ? 'text-emerald-400 hover:border-emerald-500/40 hover:bg-emerald-500/10'
                                : 'text-amber-300 hover:border-amber-500/40 hover:bg-amber-500/10'
                            }`}
                          >
                            {customer.isArchived ? (
                              <RotateCcw className="h-4 w-4" />
                            ) : (
                              <Archive className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(customer)}
                            title="Delete customer permanently"
                            className="rounded-lg border border-zinc-700 p-1.5 text-rose-400 transition hover:border-rose-500/40 hover:bg-rose-500/10"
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

            {/* Mobile / Tablet Cards */}
            <div className="divide-y divide-zinc-800 lg:hidden">
              {items.map((customer) => (
                <div key={customer._id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-yellow-400">
                          {customer.customerId}
                        </span>
                        {customer.isArchived && (
                          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                            Archived
                          </span>
                        )}
                      </div>
                      <Link
                        to={`/customers/${customer._id}`}
                        className="mt-0.5 block text-base font-bold text-white hover:text-yellow-400 hover:underline"
                      >
                        {customer.name}
                      </Link>
                      <p className="text-xs text-zinc-400">
                        {customer.phone} &bull; {customer.location || 'No location'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-zinc-400">
                        Total: {formatCurrency(customer.totalBilled ?? 0)}
                      </p>
                      <p
                        className={`text-sm font-bold ${
                          customer.pendingPayment > 0 ? 'text-yellow-400' : 'text-emerald-400'
                        }`}
                      >
                        Pending: {formatCurrency(customer.pendingPayment)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>
                      Registered: {formatDate(customer.registrationDate || customer.createdAt)}
                    </span>
                    <span className="font-semibold text-white">
                      {customer.totalWorks} work(s)
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Link
                      to={`/customers/${customer._id}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-yellow-400 hover:bg-yellow-400/10"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditModal(customer)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(customer)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/10"
                    >
                      {customer.isArchived ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(customer)}
                      className="inline-flex items-center justify-center rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                      title="Delete permanently"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination Footer */}
        {pagination && pagination.totalItems > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-zinc-950/60 px-5 py-3 text-xs text-zinc-400">
            <div className="flex items-center gap-3">
              <span>
                Page <strong className="text-yellow-400">{pagination.page}</strong> of{' '}
                <strong className="text-white">{pagination.totalPages}</strong> (
                {pagination.totalItems} customer{pagination.totalItems === 1 ? '' : 's'})
              </span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Customers per page"
                className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs font-medium text-zinc-200"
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
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 hover:border-yellow-400/50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 hover:border-yellow-400/50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <CustomerFormModal
        isOpen={isFormOpen}
        mode={formMode}
        initialCustomer={editingCustomer}
        onClose={() => setIsFormOpen(false)}
        onSaved={handleCustomerSaved}
      />

      <ArchiveCustomerModal
        customer={archiveTarget}
        isSubmitting={isArchiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.customerId}` : 'Delete Customer'}
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name} (${deleteTarget.customerId})? If this customer has repair works or payments, you will be warned before recalculating.`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          await customerService.deletePermanent(deleteTarget._id, force);
          setBannerMessage(`Customer ${deleteTarget.customerId} permanently deleted.`);
          await fetchCustomers();
        }}
      />
    </div>
  );
}
