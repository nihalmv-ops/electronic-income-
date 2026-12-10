import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  Calculator,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Plus,
  Printer,
  Sliders,
  Trash2,
  Wallet,
  X,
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
import { ApiClientError } from '../services/apiClient';
import { employeeService } from '../services/employeeService';
import { salaryService } from '../services/salaryService';
import type {
  EmployeeListItem,
  PaymentMethod,
  SalaryCalculationPreview,
  SalaryPaymentItem,
  SalaryPaymentType,
  SalaryReceiptData,
  SalaryRecordItem,
  SalaryReportsResponse,
  SalaryRulesConfig,
} from '../types/payroll.types';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatEnumLabel,
} from '../utils/formatters';

export function SalaryPaymentsPage() {
  const [searchParams] = useSearchParams();
  const initialEmpId = searchParams.get('employeeId') || '';

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [activeTab, setActiveTab] = useState<'payroll' | 'payments' | 'reports'>('payroll');
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [employeeFilter, setEmployeeFilter] = useState(initialEmpId);

  const [recordsData, setRecordsData] = useState<{
    summary: { count: number; totalEarned: number; totalPaid: number; totalPending: number };
    items: SalaryRecordItem[];
  } | null>(null);
  const [paymentsData, setPaymentsData] = useState<{
    summary: { totalPaid: number; totalAdvances: number; paidCount: number; cancelledCount: number };
    items: SalaryPaymentItem[];
  } | null>(null);
  const [reportsData, setReportsData] = useState<SalaryReportsResponse | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Payroll Calculator & Generator State
  const [calcEmpId, setCalcEmpId] = useState(initialEmpId);
  const [calcMonth, setCalcMonth] = useState(currentMonth);
  const [rules, setRules] = useState<SalaryRulesConfig>({
    paidLeaveLimit: 2,
    weeklyOffPaid: true,
    halfDayWeight: 0.5,
    absentDeductionMode: 'prorata',
    overtimeHourlyRate: 150,
  });
  const [bonusAdjustment, setBonusAdjustment] = useState('0');
  const [penaltyDeduction, setPenaltyDeduction] = useState('0');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [preview, setPreview] = useState<SalaryCalculationPreview | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Payment Modal State
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payEmpId, setPayEmpId] = useState(initialEmpId);
  const [payRecordId, setPayRecordId] = useState('');
  const [payMonth, setPayMonth] = useState(currentMonth);
  const [payType, setPayType] = useState<SalaryPaymentType>('salary');
  const [payBaseAmount, setPayBaseAmount] = useState('');
  const [payBonus, setPayBonus] = useState('0');
  const [payDeductions, setPayDeductions] = useState('0');
  const [payDate, setPayDate] = useState(now.toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [isSubmittingPay, setIsSubmittingPay] = useState(false);

  // Printable Receipt Preview Modal
  const [receiptData, setReceiptData] = useState<SalaryReceiptData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'record'; record: SalaryRecordItem }
    | { kind: 'payment'; payment: SalaryPaymentItem }
    | null
  >(null);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [emps, recs, pays, reps] = await Promise.all([
        employeeService.list({ status: 'all' }),
        salaryService.listRecords({
          month: selectedMonth || undefined,
          year: selectedMonth ? undefined : selectedYear,
          employeeId: employeeFilter || undefined,
        }),
        salaryService.listPayments({
          month: selectedMonth || undefined,
          year: selectedMonth ? undefined : selectedYear,
          employeeId: employeeFilter || undefined,
        }),
        salaryService.getReports({
          year: selectedYear,
          employeeId: employeeFilter || undefined,
        }),
      ]);
      setEmployees(emps);
      setRecordsData(recs);
      setPaymentsData(pays);
      setReportsData(reps);

      if (!calcEmpId && emps.length > 0) {
        setCalcEmpId(emps[0]._id);
      }
      if (!payEmpId && emps.length > 0) {
        setPayEmpId(emps[0]._id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load payroll data.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedMonth, selectedYear, employeeFilter, calcEmpId, payEmpId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCalculatePreview() {
    if (!calcEmpId) return;
    setError('');
    setIsCalculating(true);
    try {
      const result = await salaryService.calculate({
        employeeId: calcEmpId,
        salaryMonth: calcMonth,
        bonusAdjustment: Number(bonusAdjustment || 0),
        penaltyDeduction: Number(penaltyDeduction || 0),
        rules,
      });
      setPreview(result);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to calculate salary preview.');
    } finally {
      setIsCalculating(false);
    }
  }

  async function handleGenerateSalary() {
    if (!calcEmpId) return;
    setError('');
    setFeedback('');
    setIsGenerating(true);
    try {
      const created = await salaryService.generate({
        employeeId: calcEmpId,
        salaryMonth: calcMonth,
        bonusAdjustment: Number(bonusAdjustment || 0),
        penaltyDeduction: Number(penaltyDeduction || 0),
        adjustmentReason: adjustmentReason.trim() || undefined,
        rules,
      });
      setFeedback(`Generated monthly payroll record ${created.salaryId} for ${created.salaryMonth}.`);
      setPreview(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not generate salary record.');
    } finally {
      setIsGenerating(false);
    }
  }

  function openPaymentModalForRecord(record?: SalaryRecordItem) {
    if (record) {
      const empId = typeof record.employeeId === 'object' ? record.employeeId._id : record.employeeId;
      setPayEmpId(empId);
      setPayRecordId(record._id);
      setPayMonth(record.salaryMonth);
      setPayType(record.paidAmount > 0 ? 'partial' : 'salary');
      setPayBaseAmount(String(record.pendingAmount));
      setPayBonus('0');
      setPayDeductions('0');
    } else {
      setPayRecordId('');
      setPayMonth(selectedMonth || currentMonth);
      setPayType('advance');
      setPayBaseAmount('');
      setPayBonus('0');
      setPayDeductions('0');
    }
    setPayRef('');
    setPayNotes('');
    setIsPayModalOpen(true);
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setIsSubmittingPay(true);

    try {
      const result = await salaryService.recordPayment({
        employeeId: payEmpId,
        salaryRecordId: payRecordId || undefined,
        paymentMonth: payMonth,
        paymentType: payType,
        baseAmount: Number(payBaseAmount || 0),
        overtimeBonus: Number(payBonus || 0),
        deductions: Number(payDeductions || 0),
        paymentDate: payDate,
        paymentMethod: payMethod,
        transactionReference: payRef.trim() || undefined,
        idempotencyKey: `ui-sal-${payEmpId}-${payMonth}-${Date.now()}`,
        notes: payNotes.trim() || undefined,
      });

      setFeedback(
        `Recorded ${result.payment.paymentId} (${formatCurrency(
          result.payment.netAmount
        )}) & synced linked business expense.`
      );
      setIsPayModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to record salary payment.');
    } finally {
      setIsSubmittingPay(false);
    }
  }

  async function handleCancelPayment(payment: SalaryPaymentItem) {
    const reason = window.prompt(
      `Enter reason to cancel ${payment.paymentId} (${formatCurrency(payment.netAmount)}):`
    );
    if (!reason || reason.trim().length < 3) return;
    setError('');
    setFeedback('');
    try {
      await salaryService.cancelPayment(payment._id, reason.trim());
      setFeedback(`Cancelled ${payment.paymentId} and archived linked expense.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to cancel salary payment.');
    }
  }

  async function handleOpenReceipt(paymentId: string) {
    setError('');
    try {
      const receipt = await salaryService.getReceipt(paymentId);
      setReceiptData(receipt);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load salary receipt.');
    }
  }

  const netFormPayout = Math.max(
    0,
    Number(payBaseAmount || 0) + Number(payBonus || 0) - Number(payDeductions || 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Salary Management & Payroll
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Generate monthly salaries from attendance rules, process advances & partial payouts, and print PDF vouchers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
          >
            <option value="">All Employees</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.employeeCode} — {emp.name}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => openPaymentModalForRecord()}
            className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300"
          >
            <Plus className="h-4 w-4" />
            Record Payment / Advance
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Earned (Selected)"
          value={formatCurrency(recordsData?.summary.totalEarned ?? 0)}
          subtitle={`${recordsData?.summary.count ?? 0} generated payroll record(s)`}
          icon={Calculator}
          tone="slate"
        />
        <StatCard
          title="Salaries Paid"
          value={formatCurrency(paymentsData?.summary.totalPaid ?? 0)}
          subtitle={`${paymentsData?.summary.paidCount ?? 0} active payout voucher(s)`}
          icon={CreditCard}
          tone="emerald"
        />
        <StatCard
          title="Employee Advances"
          value={formatCurrency(paymentsData?.summary.totalAdvances ?? 0)}
          subtitle="Counted toward salary settlement"
          icon={Wallet}
          tone="amber"
        />
        <StatCard
          title="Pending Salary Balance"
          value={formatCurrency(recordsData?.summary.totalPending ?? 0)}
          subtitle="Remaining balance due to staff"
          icon={FileText}
          tone="rose"
        />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { key: 'payroll', label: 'Monthly Salary Generation' },
          { key: 'payments', label: `Salary & Advance Vouchers (${paymentsData?.items.length ?? 0})` },
          { key: 'reports', label: `Salary & Advance Reports (${selectedYear})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as 'payroll' | 'payments' | 'reports')}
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

      {activeTab === 'payroll' && (
        <div className="space-y-6">
          {/* Generator Card */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-yellow-400" />
              <h3 className="text-sm font-bold text-white">
                Configurable Attendance & Payroll Calculator
              </h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">Employee</label>
                <select
                  value={calcEmpId}
                  onChange={(e) => setCalcEmpId(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                >
                  {employees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {emp.employeeCode} — {emp.name} ({emp.salaryType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">Salary Month</label>
                <input
                  type="month"
                  value={calcMonth}
                  onChange={(e) => setCalcMonth(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  Paid Leave Allowance (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={rules.paidLeaveLimit}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, paidLeaveLimit: Number(e.target.value || 0) }))
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  OT Hourly Rate (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rules.overtimeHourlyRate}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, overtimeHourlyRate: Number(e.target.value || 0) }))
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  Absent Deduction Mode
                </label>
                <select
                  value={rules.absentDeductionMode}
                  onChange={(e) =>
                    setRules((r) => ({
                      ...r,
                      absentDeductionMode: e.target.value as 'prorata' | 'none',
                    }))
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                >
                  <option value="prorata">Pro-rata Daily Deduction</option>
                  <option value="none">No Absent Deduction</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  Approved Bonus (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={bonusAdjustment}
                  onChange={(e) => setBonusAdjustment(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  Approved Deduction (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={penaltyDeduction}
                  onChange={(e) => setPenaltyDeduction(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-400">
                  Adjustment Note
                </label>
                <input
                  type="text"
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  placeholder="Optional reason"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300">
                <input
                  type="checkbox"
                  checked={rules.weeklyOffPaid}
                  onChange={(e) => setRules((r) => ({ ...r, weeklyOffPaid: e.target.checked }))}
                  className="rounded border-zinc-700 bg-zinc-950 text-yellow-400"
                />
                Treat Weekly Off as Paid Day (Monthly staff)
              </label>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={isCalculating || !calcEmpId}
                  onClick={() => void handleCalculatePreview()}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400 disabled:opacity-50"
                >
                  {isCalculating ? 'Calculating...' : 'Preview Attendance Calculation'}
                </button>
                <button
                  type="button"
                  disabled={isGenerating || !calcEmpId}
                  onClick={() => void handleGenerateSalary()}
                  className="rounded-xl bg-yellow-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50"
                >
                  {isGenerating ? 'Generating...' : 'Generate Monthly Salary'}
                </button>
              </div>
            </div>

            {preview && (
              <div className="mt-4 rounded-xl border border-yellow-400/30 bg-zinc-950 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-yellow-400">
                    Preview: {preview.employee.name} ({preview.salaryMonth} •{' '}
                    {formatEnumLabel(preview.employee.salaryType)})
                  </p>
                  {preview.existingRecord && (
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 text-xs font-semibold text-rose-300">
                      Already Generated: {preview.existingRecord.salaryId}
                    </span>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                  <div>
                    <p className="text-zinc-500">Eligible Paid Days</p>
                    <p className="font-bold text-white">
                      {preview.attendanceBreakdown.eligiblePaidDays} days
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Gross Base + OT</p>
                    <p className="font-bold text-white">
                      {formatCurrency(preview.grossBaseSalary + preview.overtimePay)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Attendance Deduction</p>
                    <p className="font-bold text-rose-400">
                      - {formatCurrency(preview.attendanceDeduction)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Net Earned Salary</p>
                    <p className="font-bold text-emerald-400">
                      {formatCurrency(preview.earnedSalary)}
                    </p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Already Paid / Pending</p>
                    <p className="font-bold text-yellow-400">
                      {formatCurrency(preview.alreadyPaid)} / {formatCurrency(preview.pendingAmount)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Generated Salary Records Table */}
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-bold text-white">Generated Monthly Salary Records</h3>
            </div>
            {isLoading ? (
              <div className="p-8 text-center text-sm text-zinc-400">Loading payroll records...</div>
            ) : !recordsData || recordsData.items.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                No salary records generated for this filter yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                  <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Salary ID & Employee</th>
                      <th className="px-4 py-3">Attendance Summary</th>
                      <th className="px-4 py-3 text-right">Earned Salary</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Pending</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {recordsData.items.map((rec) => {
                      const emp = typeof rec.employeeId === 'object' ? rec.employeeId : null;
                      return (
                        <tr key={rec._id} className="hover:bg-zinc-950/50">
                          <td className="px-4 py-3">
                            <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                              {rec.salaryId}
                            </span>{' '}
                            <span className="font-semibold text-white">{emp?.name ?? 'Employee'}</span>
                            <p className="text-xs text-zinc-500">
                              {rec.salaryMonth} • {formatEnumLabel(rec.salaryType)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-300">
                            {rec.attendanceBreakdown.eligiblePaidDays} paid days ({rec.attendanceBreakdown.presentDays}P,{' '}
                            {rec.attendanceBreakdown.halfDays}H, {rec.attendanceBreakdown.absentDays}A)
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-white">
                            {formatCurrency(rec.earnedSalary)}
                          </td>
                          <td className="px-4 py-3 text-right text-emerald-400">
                            {formatCurrency(rec.paidAmount)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-yellow-400">
                            {formatCurrency(rec.pendingAmount)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                              {formatEnumLabel(rec.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {rec.pendingAmount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModalForRecord(rec)}
                                  className="rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                                >
                                  Pay Balance
                                </button>
                              )}
                              <button
                                type="button"
                                title="Delete Salary Record"
                                onClick={() => setDeleteTarget({ kind: 'record', record: rec })}
                                className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/10"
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
            )}
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="border-b border-zinc-800 px-5 py-3.5">
            <h3 className="text-sm font-bold text-white">
              Salary, Partial & Advance Payment Vouchers (Synced to Business Expenses)
            </h3>
          </div>
          {!paymentsData || paymentsData.items.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">
              No salary payment transactions found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Voucher & Employee</th>
                    <th className="px-4 py-3">Type & Month</th>
                    <th className="px-4 py-3">Date & Method</th>
                    <th className="px-4 py-3">Linked Expense</th>
                    <th className="px-4 py-3 text-right">Net Paid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {paymentsData.items.map((pay) => {
                    const emp = typeof pay.employeeId === 'object' ? pay.employeeId : null;
                    const exp =
                      typeof pay.linkedExpenseId === 'object' ? pay.linkedExpenseId : null;
                    return (
                      <tr key={pay._id} className="hover:bg-zinc-950/50">
                        <td className="px-4 py-3">
                          <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                            {pay.receiptNumber || pay.paymentId}
                          </span>{' '}
                          <span className="font-semibold text-white">{emp?.name ?? 'Employee'}</span>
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
                        <td className="px-4 py-3 text-xs text-zinc-400">
                          {exp ? `${exp.expenseId}${exp.isArchived ? ' (Archived)' : ''}` : '—'}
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
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              title="View Receipt"
                              onClick={() => void handleOpenReceipt(pay._id)}
                              className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Download PDF"
                              onClick={() =>
                                void salaryService.downloadReceiptPdf(
                                  pay._id,
                                  `${pay.receiptNumber || pay.paymentId}.pdf`
                                )
                              }
                              className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                            {pay.status === 'paid' && (
                              <button
                                type="button"
                                title="Cancel Payout"
                                onClick={() => void handleCancelPayment(pay)}
                                className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-amber-300 hover:border-amber-500/50"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Delete Voucher Permanently"
                              onClick={() => setDeleteTarget({ kind: 'payment', payment: pay })}
                              className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/10"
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
          )}
        </div>
      )}

      {activeTab === 'reports' && reportsData && (
        <div className="space-y-6">
          <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
            <h3 className="text-sm font-bold text-white">Annual Payroll & Advance Analytics</h3>
            <input
              type="number"
              min={2000}
              max={2100}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value || currentYear))}
              className="w-28 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
            />
          </div>

          {/* Monthly Chart */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <h4 className="mb-4 text-sm font-bold text-white">
              Monthly Earned vs Paid vs Advances ({selectedYear})
            </h4>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reportsData.monthlyBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="month" stroke="#a1a1aa" fontSize={11} />
                  <YAxis stroke="#a1a1aa" fontSize={11} tickFormatter={(v) => formatCompactCurrency(Number(v))} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#09090b',
                      borderColor: '#3f3f46',
                      borderRadius: '12px',
                      color: '#fafafa',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="earned" name="Earned" fill="#facc15" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paid" name="Total Paid" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="advances" name="Advances" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Employee-wise Report */}
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h4 className="text-sm font-bold text-white">Employee-wise Salary Summary ({selectedYear})</h4>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3 text-right">Total Earned</th>
                    <th className="px-4 py-3 text-right">Total Paid</th>
                    <th className="px-4 py-3 text-right">Advances</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {reportsData.employeeBreakdown.map((emp) => (
                    <tr key={emp.employeeId}>
                      <td className="px-4 py-3 font-medium text-white">
                        <span className="text-yellow-400">{emp.employeeCode}</span> {emp.name}
                      </td>
                      <td className="px-4 py-3 text-right text-zinc-200">
                        {formatCurrency(emp.totalEarned)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-400">
                        {formatCurrency(emp.totalPaid)}
                      </td>
                      <td className="px-4 py-3 text-right text-sky-400">
                        {formatCurrency(emp.totalAdvances)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-yellow-400">
                        {formatCurrency(emp.outstandingSalary)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Record Salary / Advance Payment Modal */}
      {isPayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-white">Record Salary / Advance Payment</h2>
                <p className="text-xs text-zinc-400">
                  Creates a voucher receipt and links one business expense entry automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPayModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Employee *
                  </label>
                  <select
                    required
                    value={payEmpId}
                    onChange={(e) => setPayEmpId(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  >
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.employeeCode} — {emp.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Payment Type *
                  </label>
                  <select
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as SalaryPaymentType)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  >
                    <option value="salary">Full / Final Monthly Salary</option>
                    <option value="partial">Partial Salary Installment</option>
                    <option value="advance">Employee Salary Advance</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Salary Month *
                  </label>
                  <input
                    type="month"
                    required
                    value={payMonth}
                    onChange={(e) => setPayMonth(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Base Amount (INR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={payBaseAmount}
                    onChange={(e) => setPayBaseAmount(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Payment Method
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Bonus Included
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={payBonus}
                    onChange={(e) => setPayBonus(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                    Deductions
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={payDeductions}
                    onChange={(e) => setPayDeductions(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                  Transaction Reference (Optional)
                </label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UPI / NEFT / Cheque reference"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                  Notes
                </label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-yellow-400/30 bg-zinc-950 px-4 py-3">
                <span className="text-xs font-semibold uppercase text-zinc-400">
                  Net Voucher Payout
                </span>
                <span className="text-lg font-extrabold text-yellow-400">
                  {formatCurrency(netFormPayout)}
                </span>
              </div>

              <div className="flex justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(false)}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPay || netFormPayout <= 0}
                  className="rounded-xl bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50"
                >
                  {isSubmittingPay ? 'Processing...' : 'Save & Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Salary Receipt Modal */}
      {receiptData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-yellow-400">
                  Salary Voucher • {receiptData.payment.receiptNumber}
                </h2>
                <p className="text-xs text-zinc-400">{receiptData.business.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptData(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-sm">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
                <p className="font-bold text-white">
                  {receiptData.employee.employeeCode} — {receiptData.employee.name}
                </p>
                <p className="text-xs text-zinc-400">
                  {formatEnumLabel(receiptData.employee.role)} •{' '}
                  {formatEnumLabel(receiptData.payment.paymentType)} ({receiptData.payment.paymentMonth})
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Paid on {formatDate(receiptData.payment.paymentDate)} via{' '}
                  {formatEnumLabel(receiptData.payment.paymentMethod)}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Monthly Earned Salary</span>
                  <span className="font-semibold text-white">
                    {formatCurrency(receiptData.financials.earnedSalary)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Previous Payments</span>
                  <span className="text-zinc-300">
                    {formatCurrency(receiptData.financials.previousPayments)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-zinc-800 pt-2">
                  <span className="font-semibold text-white">Current Payout</span>
                  <span className="font-bold text-emerald-400">
                    {formatCurrency(receiptData.financials.currentPayment)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-zinc-300">Remaining Balance</span>
                  <span className="font-bold text-yellow-400">
                    {formatCurrency(receiptData.financials.remainingBalance)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiptData(null)}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-300"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void salaryService.downloadReceiptPdf(
                      receiptData.payment._id,
                      `${receiptData.payment.receiptNumber}.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                >
                  <Download className="h-4 w-4" />
                  Download Printable PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'record'
            ? `Delete ${deleteTarget.record.salaryId}`
            : deleteTarget?.kind === 'payment'
              ? `Delete ${deleteTarget.payment.paymentId}`
              : 'Delete Payroll Entry'
        }
        description={
          deleteTarget?.kind === 'record'
            ? `Permanently delete monthly salary calculation ${deleteTarget.record.salaryId} (${deleteTarget.record.salaryMonth})?`
            : deleteTarget?.kind === 'payment'
              ? `Permanently delete salary voucher ${deleteTarget.payment.receiptNumber || deleteTarget.payment.paymentId} (${formatCurrency(deleteTarget.payment.netAmount)})?`
              : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'record') {
            await salaryService.deleteRecord(deleteTarget.record._id, force);
            setFeedback(`Salary record ${deleteTarget.record.salaryId} permanently deleted.`);
          } else {
            await salaryService.deletePayment(deleteTarget.payment._id, force);
            setFeedback(
              `Salary voucher ${deleteTarget.payment.paymentId} permanently deleted and balances recalculated.`
            );
          }
          await loadAll();
        }}
      />
    </div>
  );
}
