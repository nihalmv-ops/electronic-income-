import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  Edit3,
  History,
  MapPin,
  Package,
  Phone,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { AssignEmployeesModal } from '../components/works/AssignEmployeesModal';
import { EmployeeWorkHistoryModal } from '../components/works/EmployeeWorkHistoryModal';
import { WorkFormModal } from '../components/works/WorkFormModal';
import { WorkStatusModal } from '../components/works/WorkStatusModal';
import { ApiClientError } from '../services/apiClient';
import { customerService } from '../services/customerService';
import { employeeService } from '../services/employeeService';
import { workService } from '../services/workService';
import type { CustomerListItem } from '../types/customer.types';
import type { EmployeeSummary, WorkDetailResponse } from '../types/work.types';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatEnumLabel,
} from '../utils/formatters';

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

export function WorkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [inspectEmployeeId, setInspectEmployeeId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await workService.getHistory(id);
      setDetail(response);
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
        // Optional lookup data for modals
      }
    })();
  }, []);

  if (errorMessage && !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/works"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Repair Works
        </Link>
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-red-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDetail()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Repair Works
        </Link>

        {work && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAssignOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Assign Employees
            </button>
            <button
              type="button"
              onClick={() => setIsStatusOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Change Status
            </button>
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-900"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Work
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

      {isLoading || !work ? (
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-2xl bg-white p-6" />
          <div className="h-56 animate-pulse rounded-2xl bg-white p-6" />
        </div>
      ) : (
        <>
          {/* Overview & Customer Information */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-md bg-navy-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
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
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {formatEnumLabel(work.serviceType)} &bull; {formatEnumLabel(work.priority)} Priority
                </span>
              </div>

              <h2 className="mt-3 text-2xl font-bold text-navy-900">{work.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {work.description || 'No detailed repair description provided.'}
              </p>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                <div>
                  <span className="font-semibold text-navy-900">Service Location: </span>
                  {work.locationAddress}
                </div>
              </div>

              {work.notes && (
                <p className="mt-3 text-xs text-slate-500">
                  <strong className="text-slate-700">Internal Notes:</strong> {work.notes}
                </p>
              )}
            </section>

            {/* Customer Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Customer Information
              </h3>
              <div className="mt-4 space-y-3">
                <div>
                  <span className="font-mono text-xs font-semibold text-navy-700">
                    {work.customerId?.customerId}
                  </span>
                  <Link
                    to={`/customers/${work.customerId?._id}`}
                    className="mt-0.5 block text-lg font-bold text-navy-900 hover:underline"
                  >
                    {work.customerId?.name}
                  </Link>
                </div>
                <p className="flex items-center gap-2 text-sm text-slate-700">
                  <Phone className="h-4 w-4 text-navy-700" />
                  {work.customerId?.phone}
                </p>
                {work.customerId?.location && (
                  <p className="flex items-center gap-2 text-sm text-slate-600">
                    <MapPin className="h-4 w-4 text-navy-700" />
                    {work.customerId.location}
                  </p>
                )}
                <Link
                  to={`/customers/${work.customerId?._id}`}
                  className="mt-2 inline-block text-xs font-semibold text-navy-700 hover:underline"
                >
                  Open full customer profile &rarr;
                </Link>
              </div>
            </section>
          </div>

          {/* Dates & Financial Summary */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Date Tracking */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <div className="mb-4 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-navy-800" />
                <h3 className="text-base font-bold text-navy-900">Date &amp; Duration Tracking</h3>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Registration Date</dt>
                  <dd className="mt-0.5 font-semibold text-navy-900">
                    {formatDate(work.registrationDate || work.createdAt)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Scheduled Date</dt>
                  <dd className="mt-0.5 font-semibold text-navy-900">
                    {formatDate(work.scheduledDate)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Actual Start Date &amp; Time</dt>
                  <dd className="mt-0.5 font-semibold text-navy-900">
                    {formatDateTime(work.actualStartDate)}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <dt className="text-xs text-slate-500">Completion Date &amp; Time</dt>
                  <dd className="mt-0.5 font-semibold text-navy-900">
                    {formatDateTime(work.completedDate)}
                  </dd>
                </div>
                <div className="rounded-lg bg-navy-50 p-3 sm:col-span-2">
                  <dt className="text-xs text-navy-700">Working Days</dt>
                  <dd className="mt-0.5 text-base font-bold text-navy-900">
                    {work.workingDays ?? 0} day(s)
                  </dd>
                </div>
              </dl>
            </section>

            {/* Billing Breakdown */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
              <div className="mb-4 flex items-center gap-2">
                <Wrench className="h-4 w-4 text-navy-800" />
                <h3 className="text-base font-bold text-navy-900">Charges &amp; Billing Summary</h3>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-slate-500">
                  <span>Business Material Cost (Internal)</span>
                  <span>{formatCurrency(work.materialCost)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Customer Material Charge</span>
                  <span className="font-semibold">
                    {formatCurrency(work.materialCustomerCharge)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Labour Charge</span>
                  <span className="font-semibold">{formatCurrency(work.laborCharge)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Other Charges</span>
                  <span className="font-semibold">{formatCurrency(work.otherCharges)}</span>
                </div>
                {work.discount > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>Discount</span>
                    <span>-{formatCurrency(work.discount)}</span>
                  </div>
                )}

                <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-navy-900">
                  <span>Total Customer Bill</span>
                  <span>{formatCurrency(work.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Amount Received</span>
                  <span className="font-semibold">{formatCurrency(work.paidAmount)}</span>
                </div>
                <div className="flex justify-between rounded-lg bg-amber-50 px-3 py-2 font-bold text-amber-800">
                  <span>Outstanding Balance</span>
                  <span>{formatCurrency(work.balanceAmount)}</span>
                </div>
              </div>
            </section>
          </div>

          {/* Assigned Employees & Assignment History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-navy-800" />
                <h3 className="text-base font-bold text-navy-900">
                  Assigned Employees &amp; Working History
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Click any employee to view all jobs assigned to them
              </span>
            </div>

            {work.assignedEmployeeIds.length === 0 && work.assignmentHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No employees assigned to this repair job yet.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {work.assignedEmployeeIds.map((emp) => (
                    <button
                      key={emp._id}
                      type="button"
                      onClick={() => setInspectEmployeeId(emp._id)}
                      className="inline-flex items-center gap-2 rounded-lg border border-navy-200 bg-navy-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-navy-100"
                    >
                      <span>{emp.name}</span>
                      <span className="font-mono text-[11px] text-navy-700">
                        ({emp.employeeCode})
                      </span>
                    </button>
                  ))}
                </div>

                {work.assignmentHistory.length > 0 && (
                  <div className="overflow-x-auto border-t border-slate-100 pt-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <History className="h-3.5 w-3.5" />
                      Assignment Log
                    </div>
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-4">Employee</th>
                          <th className="py-2 pr-4">Role</th>
                          <th className="py-2 pr-4">Assigned At</th>
                          <th className="py-2 pr-4">Unassigned At</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {work.assignmentHistory.map((entry, idx) => {
                          const empObj =
                            typeof entry.employeeId === 'object' ? entry.employeeId : null;
                          return (
                            <tr key={entry._id ?? idx}>
                              <td className="py-2 pr-4 font-semibold text-navy-900">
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
                              <td className="py-2 pr-4 text-slate-600">
                                {empObj ? formatEnumLabel(empObj.role) : '—'}
                              </td>
                              <td className="py-2 pr-4 text-slate-600">
                                {formatDateTime(entry.assignedAt)}
                              </td>
                              <td className="py-2 pr-4 text-slate-600">
                                {formatDateTime(entry.unassignedAt)}
                              </td>
                              <td className="py-2 pr-4">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    entry.isActive
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {entry.isActive ? 'Active' : 'Removed'}
                                </span>
                              </td>
                              <td className="py-2 text-slate-500">{entry.notes || '—'}</td>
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
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-navy-800" />
                <h3 className="text-base font-bold text-navy-900">Materials Used</h3>
              </div>
              <span className="text-xs text-slate-500">
                {work.materials.length} line item(s)
              </span>
            </div>

            {work.materials.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-slate-500">
                No itemized materials recorded for this work.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <th className="px-6 py-3">Material Name</th>
                      <th className="px-6 py-3 text-right">Quantity</th>
                      <th className="px-6 py-3 text-right">Unit Cost</th>
                      <th className="px-6 py-3 text-right">Total Cost</th>
                      <th className="px-6 py-3 text-right">Customer Charge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {work.materials.map((mat, idx) => (
                      <tr key={mat._id ?? idx}>
                        <td className="px-6 py-3 font-medium text-navy-900">{mat.name}</td>
                        <td className="px-6 py-3 text-right">{mat.quantity}</td>
                        <td className="px-6 py-3 text-right">{formatCurrency(mat.unitCost)}</td>
                        <td className="px-6 py-3 text-right text-slate-600">
                          {formatCurrency(mat.totalCost ?? mat.quantity * mat.unitCost)}
                        </td>
                        <td className="px-6 py-3 text-right font-semibold text-navy-900">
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
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-700" />
                <h3 className="text-base font-bold text-navy-900">Payments Received</h3>
              </div>
              <span className="text-xs text-slate-500">{payments.length} receipt(s)</span>
            </div>

            {payments.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-slate-500">
                No customer payments recorded against this work yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <th className="px-6 py-3">Receipt #</th>
                      <th className="px-6 py-3">Method</th>
                      <th className="px-6 py-3">Reference</th>
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((payment) => (
                      <tr key={payment._id}>
                        <td className="px-6 py-3 font-mono text-xs font-semibold text-navy-800">
                          {payment.receiptNumber}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-600">
                          {formatEnumLabel(payment.paymentMethod)}
                        </td>
                        <td className="px-6 py-3 font-mono text-xs text-slate-500">
                          {payment.transactionReference || '—'}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-500">
                          {formatDate(payment.paymentDate)}
                        </td>
                        <td className="px-6 py-3 text-right font-bold text-emerald-700">
                          +{formatCurrency(payment.amount)}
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
          setBannerMessage(
            `Work status updated to ${formatEnumLabel(updated.status)}.`
          );
          void loadDetail();
        }}
      />

      <EmployeeWorkHistoryModal
        employeeId={inspectEmployeeId}
        onClose={() => setInspectEmployeeId(null)}
      />
    </div>
  );
}
