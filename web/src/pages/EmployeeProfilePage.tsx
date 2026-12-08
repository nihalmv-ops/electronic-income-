import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck,
  CreditCard,
  Download,
  Edit3,
  Phone,
  Wrench,
} from 'lucide-react';
import { StatCard } from '../components/dashboard/StatCard';
import { EmployeeFormModal } from '../components/employees/EmployeeFormModal';
import { ApiClientError } from '../services/apiClient';
import { employeeService } from '../services/employeeService';
import { salaryService } from '../services/salaryService';
import type { EmployeeProfileResponse } from '../types/payroll.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../utils/formatters';

const ATTENDANCE_BADGE: Record<string, string> = {
  present: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  half_day: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  paid_leave: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  leave: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  weekly_off: 'bg-zinc-700/40 text-zinc-300 border-zinc-600',
  absent: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<EmployeeProfileResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'works' | 'attendance' | 'salary'>('works');
  const [isEditOpen, setIsEditOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError('');
    try {
      const data = await employeeService.getProfile(id);
      setProfile(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load employee profile.');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-10 text-center text-sm text-zinc-400">
        Loading employee profile...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="space-y-4">
        <Link
          to="/employees"
          className="inline-flex items-center gap-2 text-sm font-semibold text-yellow-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Employees
        </Link>
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-300">
          {error || 'Employee not found.'}
        </div>
      </div>
    );
  }

  const { employee, workSummary, works, attendanceSummary, attendanceHistory, salarySummary, salaryRecords, paymentHistory } =
    profile;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Link
            to="/employees"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-yellow-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Employees
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-lg bg-yellow-400 px-2.5 py-1 text-xs font-extrabold text-zinc-950">
              {employee.employeeCode}
            </span>
            <h1 className="text-2xl font-bold text-white">{employee.name}</h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                employee.isActive
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border border-zinc-700 bg-zinc-800 text-zinc-400'
              }`}
            >
              {employee.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Phone className="h-3.5 w-3.5 text-yellow-400" />
              {employee.phone}
            </span>
            <span>Role: {formatEnumLabel(employee.role)}</span>
            <span>Joined: {formatDate(employee.joiningDate)}</span>
            <span>
              Pay Rate:{' '}
              <strong className="text-zinc-200">
                {formatCurrency(
                  employee.salaryType === 'monthly'
                    ? employee.monthlySalary || employee.baseSalary
                    : employee.dailyWage || employee.baseSalary
                )}
                /{employee.salaryType === 'monthly' ? 'month' : 'day'}
              </strong>
            </span>
          </div>
          {employee.address && (
            <p className="mt-1.5 text-xs text-zinc-500">{employee.address}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Profile
          </button>
          <Link
            to={`/attendance?employeeId=${employee._id}`}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            <CalendarCheck className="h-3.5 w-3.5" />
            Attendance Log
          </Link>
          <Link
            to={`/salary-payments?employeeId=${employee._id}`}
            className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
          >
            <CreditCard className="h-3.5 w-3.5" />
            Process Salary / Advance
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Working Days"
          value={String(attendanceSummary.totalWorkingDays)}
          subtitle={`${attendanceSummary.eligiblePaidDays} eligible paid days • ${attendanceSummary.totalOvertimeHours}h OT`}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title="Repair Jobs Assigned"
          value={`${workSummary.completedWorks} / ${workSummary.totalWorks}`}
          subtitle={`${workSummary.currentlyAssignedWorks} currently active`}
          icon={Wrench}
          tone="slate"
        />
        <StatCard
          title="Total Paid (Incl. Advances)"
          value={formatCurrency(salarySummary.totalPaidSalary)}
          subtitle={`Advances: ${formatCurrency(salarySummary.totalAdvancesPaid)}`}
          icon={CreditCard}
          tone="amber"
        />
        <StatCard
          title="Pending Salary"
          value={formatCurrency(salarySummary.pendingSalary)}
          subtitle={`Earned records: ${formatCurrency(salarySummary.totalEarnedSalary)}`}
          icon={CreditCard}
          tone="rose"
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { key: 'works', label: `Work History (${works.length})` },
          { key: 'attendance', label: `Attendance History (${attendanceHistory.length})` },
          {
            key: 'salary',
            label: `Salary & Payments (${salaryRecords.length} / ${paymentHistory.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as 'works' | 'attendance' | 'salary')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === tab.key
                ? 'bg-yellow-400 text-zinc-950'
                : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'works' && (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          {works.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">
              No repair jobs have been assigned to this employee yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Work</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Dates & Working Days</th>
                    <th className="px-4 py-3">Job Status</th>
                    <th className="px-4 py-3 text-right">Total Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {works.map((work) => (
                    <tr key={work._id} className="hover:bg-zinc-950/50">
                      <td className="px-4 py-3">
                        <Link
                          to={`/works/${work._id}`}
                          className="font-semibold text-yellow-400 hover:underline"
                        >
                          {work.workNumber}
                        </Link>
                        <p className="text-sm font-medium text-white">{work.title}</p>
                        <p className="text-xs text-zinc-500">
                          {work.isCurrentlyAssigned ? 'Currently Assigned' : 'Past Assignment'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-200">
                          {work.customerId?.name ?? 'Customer'}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {work.customerId?.location ?? work.customerId?.phone ?? ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300">
                        <p>Start: {work.actualStartDate ? formatDate(work.actualStartDate) : '—'}</p>
                        <p>Done: {work.completedDate ? formatDate(work.completedDate) : '—'}</p>
                        <p className="text-zinc-500">{work.workingDays} working day(s)</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                          {formatEnumLabel(work.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-white">
                        {formatCurrency(work.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
              <p className="text-xs text-zinc-400">Present</p>
              <p className="text-xl font-bold text-emerald-400">{attendanceSummary.presentDays}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
              <p className="text-xs text-zinc-400">Half Day</p>
              <p className="text-xl font-bold text-amber-400">{attendanceSummary.halfDays}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
              <p className="text-xs text-zinc-400">Paid Leave</p>
              <p className="text-xl font-bold text-sky-400">{attendanceSummary.paidLeaveDays}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
              <p className="text-xs text-zinc-400">Weekly Off</p>
              <p className="text-xl font-bold text-zinc-300">{attendanceSummary.weeklyOffDays}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
              <p className="text-xs text-zinc-400">Absent</p>
              <p className="text-xl font-bold text-rose-400">{attendanceSummary.absentDays}</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            {attendanceHistory.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                No attendance entries recorded for this employee yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                  <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">In / Out</th>
                      <th className="px-4 py-3">Overtime</th>
                      <th className="px-4 py-3">Notes / Corrections</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {attendanceHistory.map((att) => {
                      const corrections = (att.auditHistory ?? []).filter(
                        (a) => a.action === 'corrected'
                      );
                      return (
                        <tr key={att._id} className="hover:bg-zinc-950/50">
                          <td className="px-4 py-3 font-medium text-white">
                            {new Date(att.date).toISOString().slice(0, 10)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                ATTENDANCE_BADGE[att.status] ?? 'border-zinc-700 text-zinc-300'
                              }`}
                            >
                              {formatEnumLabel(att.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-400">
                            {att.checkInTime || att.checkOutTime
                              ? `${att.checkInTime ?? '--:--'} - ${att.checkOutTime ?? '--:--'}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{att.overtimeHours} hrs</td>
                          <td className="px-4 py-3 text-xs text-zinc-400">
                            <p>{att.notes || '—'}</p>
                            {corrections.length > 0 && (
                              <p className="mt-0.5 text-yellow-400">
                                Corrected {corrections.length}x (Latest: {corrections[corrections.length - 1].reason})
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'salary' && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-bold text-white">Generated Monthly Salary History</h3>
            </div>
            {salaryRecords.length === 0 ? (
              <div className="p-6 text-center text-sm text-zinc-400">
                No monthly salary records generated yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                  <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Salary ID & Month</th>
                      <th className="px-4 py-3">Eligible Days</th>
                      <th className="px-4 py-3 text-right">Earned Salary</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Pending</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {salaryRecords.map((sr) => (
                      <tr key={sr._id}>
                        <td className="px-4 py-3">
                          <span className="font-bold text-yellow-400">{sr.salaryId}</span>
                          <p className="text-xs text-zinc-400">{sr.salaryMonth}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-300">
                          {sr.attendanceBreakdown.eligiblePaidDays} days ({sr.attendanceBreakdown.presentDays}P /{' '}
                          {sr.attendanceBreakdown.halfDays}H / {sr.attendanceBreakdown.absentDays}A)
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-white">
                          {formatCurrency(sr.earnedSalary)}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-400">
                          {formatCurrency(sr.paidAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-yellow-400">
                          {formatCurrency(sr.pendingAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                            {formatEnumLabel(sr.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-bold text-white">Salary & Advance Payment Vouchers</h3>
            </div>
            {paymentHistory.length === 0 ? (
              <div className="p-6 text-center text-sm text-zinc-400">
                No salary payouts recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                  <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Voucher</th>
                      <th className="px-4 py-3">Type & Month</th>
                      <th className="px-4 py-3">Date & Method</th>
                      <th className="px-4 py-3 text-right">Net Paid</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {paymentHistory.map((pay) => (
                      <tr key={pay._id}>
                        <td className="px-4 py-3">
                          <p className="font-bold text-yellow-400">
                            {pay.receiptNumber || pay.paymentId}
                          </p>
                          <p className="text-xs text-zinc-500">{pay.paymentId}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-semibold uppercase text-zinc-200">
                            {formatEnumLabel(pay.paymentType)}
                          </span>
                          <p className="text-xs text-zinc-500">{pay.paymentMonth}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-300">
                          <p>{formatDate(pay.paymentDate)}</p>
                          <p className="text-zinc-500">{formatEnumLabel(pay.paymentMethod)}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-white">
                          {formatCurrency(pay.netAmount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              pay.status === 'paid'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {formatEnumLabel(pay.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void salaryService.downloadReceiptPdf(
                                pay._id,
                                `${pay.receiptNumber || pay.paymentId}.pdf`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <EmployeeFormModal
        isOpen={isEditOpen}
        employee={employee}
        onClose={() => setIsEditOpen(false)}
        onSaved={() => void loadProfile()}
      />
    </div>
  );
}
