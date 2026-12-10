import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  Trash2,
  X,
} from 'lucide-react';
import { DeleteConfirmModal } from '../components/common/DeleteConfirmModal';
import { StatCard } from '../components/dashboard/StatCard';
import { ApiClientError } from '../services/apiClient';
import { attendanceService } from '../services/attendanceService';
import { employeeService } from '../services/employeeService';
import type {
  AttendanceRecord,
  AttendanceReportResponse,
  AttendanceStatus,
  EmployeeListItem,
} from '../types/payroll.types';
import { formatDate, formatEnumLabel } from '../utils/formatters';

type MarkableStatus = Exclude<AttendanceStatus, 'leave'>;

const STATUS_OPTIONS: Array<{ value: MarkableStatus; label: string; badgeClass: string }> = [
  {
    value: 'present',
    label: 'Present',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    value: 'half_day',
    label: 'Half Day',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  {
    value: 'paid_leave',
    label: 'Paid Leave',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  {
    value: 'weekly_off',
    label: 'Weekly Off',
    badgeClass: 'border-zinc-600 bg-zinc-800 text-zinc-300',
  },
  {
    value: 'absent',
    label: 'Absent',
    badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
];

function getBadgeClass(status: AttendanceStatus): string {
  if (status === 'leave') return 'border-sky-500/40 bg-sky-500/15 text-sky-300';
  return STATUS_OPTIONS.find((s) => s.value === status)?.badgeClass ?? 'border-zinc-700 text-zinc-300';
}

function getDaysInMonthArray(monthStr: string): string[] {
  const [y, m] = monthStr.split('-').map(Number);
  const daysCount = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const list: string[] = [];
  for (let d = 1; d <= daysCount; d += 1) {
    list.push(`${monthStr}-${String(d).padStart(2, '0')}`);
  }
  return list;
}

export function AttendancePage() {
  const [searchParams] = useSearchParams();
  const initialEmpFilter = searchParams.get('employeeId') || '';

  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthIso = todayIso.slice(0, 7);

  const [activeTab, setActiveTab] = useState<'daily' | 'calendar' | 'reports'>('daily');
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthIso);
  const [employeeFilter, setEmployeeFilter] = useState(initialEmpFilter);

  const [dailyRecords, setDailyRecords] = useState<AttendanceRecord[]>([]);
  const [monthRecords, setMonthRecords] = useState<AttendanceRecord[]>([]);
  const [reportData, setReportData] = useState<AttendanceReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Draft map for bulk daily marking
  const [draftEntries, setDraftEntries] = useState<
    Record<string, { status: MarkableStatus; overtimeHours: string; notes: string }>
  >({});
  const [isSubmittingBulk, setIsSubmittingBulk] = useState(false);

  // Correction Modal
  const [correctingRecord, setCorrectingRecord] = useState<AttendanceRecord | null>(null);
  const [corrStatus, setCorrStatus] = useState<MarkableStatus>('present');
  const [corrOvertime, setCorrOvertime] = useState('0');
  const [corrNotes, setCorrNotes] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [isSavingCorrection, setIsSavingCorrection] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AttendanceRecord | null>(null);

  const loadEmployees = useCallback(async () => {
    const list = await employeeService.list({ status: 'all' });
    setEmployees(list);
    setDraftEntries((prev) => {
      const next = { ...prev };
      for (const emp of list) {
        if (!next[emp._id]) {
          next[emp._id] = { status: 'present', overtimeHours: '0', notes: '' };
        }
      }
      return next;
    });
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [dailyRes, monthRes, reportRes] = await Promise.all([
        attendanceService.list({
          date: selectedDate,
          employeeId: employeeFilter || undefined,
        }),
        attendanceService.list({
          month: selectedMonth,
          employeeId: employeeFilter || undefined,
        }),
        attendanceService.getReports({
          month: selectedMonth,
          employeeId: employeeFilter || undefined,
        }),
      ]);
      setDailyRecords(dailyRes.items);
      setMonthRecords(monthRes.items);
      setReportData(reportRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load attendance data.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedDate, selectedMonth, employeeFilter]);

  useEffect(() => {
    void loadEmployees().then(() => loadData());
  }, [loadEmployees, loadData]);

  const markedMapForSelectedDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of dailyRecords) {
      const empId = typeof rec.employeeId === 'string' ? rec.employeeId : rec.employeeId._id;
      map.set(empId, rec);
    }
    return map;
  }, [dailyRecords]);

  const activeUnmarkedEmployees = useMemo(
    () => employees.filter((e) => e.isActive && !markedMapForSelectedDate.has(e._id)),
    [employees, markedMapForSelectedDate]
  );

  async function handleBulkSubmit() {
    if (activeUnmarkedEmployees.length === 0) return;
    setError('');
    setFeedback('');
    setIsSubmittingBulk(true);

    try {
      const result = await attendanceService.markBulk({
        date: selectedDate,
        entries: activeUnmarkedEmployees.map((emp) => {
          const d = draftEntries[emp._id] ?? { status: 'present', overtimeHours: '0', notes: '' };
          return {
            employeeId: emp._id,
            status: d.status,
            overtimeHours: Number(d.overtimeHours || 0),
            notes: d.notes.trim() || undefined,
          };
        }),
      });
      setFeedback(
        `Saved ${result.createdCount} attendance entry(ies) for ${result.date}${
          result.skippedCount > 0 ? ` (${result.skippedCount} duplicate skipped)` : ''
        }.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save attendance.');
    } finally {
      setIsSubmittingBulk(false);
    }
  }

  async function handleSingleQuickMark(empId: string) {
    const d = draftEntries[empId] ?? { status: 'present', overtimeHours: '0', notes: '' };
    setError('');
    setFeedback('');
    try {
      await attendanceService.markSingle({
        employeeId: empId,
        date: selectedDate,
        status: d.status,
        overtimeHours: Number(d.overtimeHours || 0),
        notes: d.notes.trim() || undefined,
      });
      setFeedback(`Attendance marked for ${selectedDate}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not mark attendance.');
    }
  }

  function openCorrectionModal(rec: AttendanceRecord) {
    setCorrectingRecord(rec);
    setCorrStatus(rec.status === 'leave' ? 'paid_leave' : rec.status);
    setCorrOvertime(String(rec.overtimeHours ?? 0));
    setCorrNotes(rec.notes ?? '');
    setCorrReason('');
  }

  async function handleSaveCorrection(e: FormEvent) {
    e.preventDefault();
    if (!correctingRecord) return;
    setError('');
    setFeedback('');
    setIsSavingCorrection(true);
    try {
      await attendanceService.correct(correctingRecord._id, {
        status: corrStatus,
        overtimeHours: Number(corrOvertime || 0),
        notes: corrNotes.trim() || undefined,
        reason: corrReason.trim(),
      });
      setFeedback('Attendance record corrected and audit trail updated.');
      setCorrectingRecord(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to correct attendance.');
    } finally {
      setIsSavingCorrection(false);
    }
  }

  const calendarDays = useMemo(() => getDaysInMonthArray(selectedMonth), [selectedMonth]);

  const calendarGridData = useMemo(() => {
    const byEmpAndDate = new Map<string, AttendanceRecord>();
    for (const rec of monthRecords) {
      const empId = typeof rec.employeeId === 'string' ? rec.employeeId : rec.employeeId._id;
      const dateKey = new Date(rec.date).toISOString().slice(0, 10);
      byEmpAndDate.set(`${empId}__${dateKey}`, rec);
    }
    return byEmpAndDate;
  }, [monthRecords]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Attendance Management</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Daily attendance marking, duplicate-safe entry, monthly calendar, corrections & audit logs.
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
        </div>
      </div>

      {/* Stat Cards for Selected Month */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Present / Half Days"
          value={`${reportData?.summary.presentDays ?? 0} / ${reportData?.summary.halfDays ?? 0}`}
          subtitle={`${reportData?.summary.eligiblePaidDays ?? 0} eligible paid days in ${selectedMonth}`}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title="Paid Leave / Weekly Off"
          value={`${reportData?.summary.paidLeaveDays ?? 0} / ${reportData?.summary.weeklyOffDays ?? 0}`}
          subtitle="Configured leave & off tracking"
          icon={CalendarDays}
          tone="slate"
        />
        <StatCard
          title="Absent Days"
          value={String(reportData?.summary.absentDays ?? 0)}
          subtitle="Unpaid absences recorded"
          icon={ClipboardList}
          tone="rose"
        />
        <StatCard
          title="Overtime & Corrections"
          value={`${reportData?.summary.totalOvertimeHours ?? 0} hrs`}
          subtitle={`${reportData?.summary.correctionsCount ?? 0} audited correction(s)`}
          icon={History}
          tone="amber"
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

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { key: 'daily', label: 'Daily Attendance Entry' },
          { key: 'calendar', label: `Monthly Calendar (${selectedMonth})` },
          { key: 'reports', label: 'Attendance Reports' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as 'daily' | 'calendar' | 'reports')}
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

      {activeTab === 'daily' && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Attendance Date
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            {activeUnmarkedEmployees.length > 0 && (
              <button
                type="button"
                disabled={isSubmittingBulk}
                onClick={() => void handleBulkSubmit()}
                className="rounded-xl bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300 disabled:opacity-50"
              >
                {isSubmittingBulk
                  ? 'Saving...'
                  : `Mark All Unmarked (${activeUnmarkedEmployees.length})`}
              </button>
            )}
          </div>

          {/* Unmarked Active Employees */}
          {activeUnmarkedEmployees.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
              <div className="border-b border-zinc-800 px-5 py-3.5">
                <h3 className="text-sm font-bold text-white">
                  Unmarked Active Employees ({selectedDate})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                  <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">OT (hrs)</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {activeUnmarkedEmployees.map((emp) => {
                      const d = draftEntries[emp._id] ?? {
                        status: 'present' as MarkableStatus,
                        overtimeHours: '0',
                        notes: '',
                      };
                      return (
                        <tr key={emp._id}>
                          <td className="px-4 py-3">
                            <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                              {emp.employeeCode}
                            </span>{' '}
                            <span className="font-semibold text-white">{emp.name}</span>
                            <p className="text-xs text-zinc-500">{formatEnumLabel(emp.role)}</p>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={d.status}
                              onChange={(e) =>
                                setDraftEntries((prev) => ({
                                  ...prev,
                                  [emp._id]: { ...d, status: e.target.value as MarkableStatus },
                                }))
                              }
                              className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              min={0}
                              max={24}
                              step="0.5"
                              value={d.overtimeHours}
                              onChange={(e) =>
                                setDraftEntries((prev) => ({
                                  ...prev,
                                  [emp._id]: { ...d, overtimeHours: e.target.value },
                                }))
                              }
                              className="w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="text"
                              value={d.notes}
                              onChange={(e) =>
                                setDraftEntries((prev) => ({
                                  ...prev,
                                  [emp._id]: { ...d, notes: e.target.value },
                                }))
                              }
                              placeholder="Optional note"
                              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleSingleQuickMark(emp._id)}
                              className="rounded-lg bg-yellow-400/90 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                            >
                              Mark
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Recorded Entries for Selected Date */}
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-bold text-white">
                Marked Attendance ({selectedDate}) • {dailyRecords.length} record(s)
              </h3>
            </div>
            {isLoading ? (
              <div className="p-8 text-center text-sm text-zinc-400">Loading attendance...</div>
            ) : dailyRecords.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                No attendance records saved yet for {selectedDate}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                  <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Overtime</th>
                      <th className="px-4 py-3">Audit History / Notes</th>
                      <th className="px-4 py-3 text-right">Correct</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {dailyRecords.map((rec) => {
                      const emp = typeof rec.employeeId === 'object' ? rec.employeeId : null;
                      const corrections = (rec.auditHistory ?? []).filter(
                        (a) => a.action === 'corrected'
                      );
                      return (
                        <tr key={rec._id}>
                          <td className="px-4 py-3">
                            <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                              {emp?.employeeCode ?? 'EMP'}
                            </span>{' '}
                            <span className="font-semibold text-white">{emp?.name ?? 'Employee'}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getBadgeClass(
                                rec.status
                              )}`}
                            >
                              {formatEnumLabel(rec.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{rec.overtimeHours} hrs</td>
                          <td className="px-4 py-3 text-xs text-zinc-400">
                            <p>{rec.notes || '—'}</p>
                            {corrections.length > 0 && (
                              <p className="mt-0.5 text-yellow-400">
                                {corrections.length} correction(s) • Latest:{' '}
                                {corrections[corrections.length - 1].reason}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openCorrectionModal(rec)}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Correct
                              </button>
                              <button
                                type="button"
                                title="Delete Attendance Record"
                                onClick={() => setDeleteTarget(rec)}
                                className="rounded-lg border border-zinc-700 bg-zinc-950 p-1 text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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

      {activeTab === 'calendar' && (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-5 py-3.5">
            <h3 className="text-sm font-bold text-white">
              Monthly Attendance Calendar ({selectedMonth})
            </h3>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">P = Present</span>
              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-300">H = Half Day</span>
              <span className="rounded bg-sky-500/20 px-2 py-0.5 text-sky-300">L = Paid Leave</span>
              <span className="rounded bg-zinc-700 px-2 py-0.5 text-zinc-300">W = Weekly Off</span>
              <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-300">A = Absent</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400">
                <tr>
                  <th className="sticky left-0 z-10 border-b border-zinc-800 bg-zinc-950 px-3 py-2.5 font-semibold">
                    Employee
                  </th>
                  {calendarDays.map((day) => (
                    <th key={day} className="border-b border-zinc-800 px-1.5 py-2.5 text-center font-medium">
                      {day.slice(8)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {employees
                  .filter((e) => !employeeFilter || e._id === employeeFilter)
                  .map((emp) => (
                    <tr key={emp._id} className="hover:bg-zinc-950/50">
                      <td className="sticky left-0 z-10 border-r border-zinc-800 bg-zinc-900 px-3 py-2 font-medium text-white whitespace-nowrap">
                        <span className="text-yellow-400">{emp.employeeCode}</span> {emp.name}
                      </td>
                      {calendarDays.map((day) => {
                        const rec = calendarGridData.get(`${emp._id}__${day}`);
                        let symbol = '·';
                        let cellClass = 'text-zinc-600 hover:bg-zinc-800';
                        if (rec) {
                          if (rec.status === 'present') {
                            symbol = 'P';
                            cellClass = 'bg-emerald-500/20 text-emerald-300 font-bold';
                          } else if (rec.status === 'half_day') {
                            symbol = 'H';
                            cellClass = 'bg-amber-500/20 text-amber-300 font-bold';
                          } else if (rec.status === 'paid_leave' || rec.status === 'leave') {
                            symbol = 'L';
                            cellClass = 'bg-sky-500/20 text-sky-300 font-bold';
                          } else if (rec.status === 'weekly_off') {
                            symbol = 'W';
                            cellClass = 'bg-zinc-700/60 text-zinc-200 font-bold';
                          } else if (rec.status === 'absent') {
                            symbol = 'A';
                            cellClass = 'bg-rose-500/20 text-rose-300 font-bold';
                          }
                        }

                        return (
                          <td key={day} className="p-1 text-center">
                            <button
                              type="button"
                              title={
                                rec
                                  ? `${emp.name} on ${day}: ${formatEnumLabel(rec.status)} (Click to correct)`
                                  : `Mark attendance for ${emp.name} on ${day}`
                              }
                              onClick={() => {
                                if (rec) {
                                  openCorrectionModal(rec);
                                } else {
                                  setSelectedDate(day);
                                  setActiveTab('daily');
                                }
                              }}
                              className={`h-7 w-7 rounded-md text-[11px] transition ${cellClass}`}
                            >
                              {symbol}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="border-b border-zinc-800 px-5 py-3.5">
            <h3 className="text-sm font-bold text-white">
              Employee-wise Attendance Report ({reportData?.range.label ?? selectedMonth})
            </h3>
          </div>
          {!reportData || reportData.employeeBreakdown.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">
              No attendance report data available.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
                <thead className="bg-zinc-950 text-xs font-semibold uppercase text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3 text-center">Present</th>
                    <th className="px-4 py-3 text-center">Half</th>
                    <th className="px-4 py-3 text-center">Paid Leave</th>
                    <th className="px-4 py-3 text-center">Weekly Off</th>
                    <th className="px-4 py-3 text-center">Absent</th>
                    <th className="px-4 py-3 text-center">Paid Days</th>
                    <th className="px-4 py-3 text-center">OT Hrs</th>
                    <th className="px-4 py-3 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {reportData.employeeBreakdown.map((row) => (
                    <tr key={row.employeeId} className="hover:bg-zinc-950/50">
                      <td className="px-4 py-3">
                        <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 text-xs font-bold text-yellow-400">
                          {row.employeeCode}
                        </span>{' '}
                        <span className="font-semibold text-white">{row.name}</span>
                      </td>
                      <td className="px-4 py-3 text-center text-emerald-400 font-semibold">
                        {row.presentDays}
                      </td>
                      <td className="px-4 py-3 text-center text-amber-400">{row.halfDays}</td>
                      <td className="px-4 py-3 text-center text-sky-400">{row.paidLeaveDays}</td>
                      <td className="px-4 py-3 text-center text-zinc-300">{row.weeklyOffDays}</td>
                      <td className="px-4 py-3 text-center text-rose-400">{row.absentDays}</td>
                      <td className="px-4 py-3 text-center font-bold text-white">
                        {row.eligiblePaidDays}
                      </td>
                      <td className="px-4 py-3 text-center text-zinc-300">{row.overtimeHours}</td>
                      <td className="px-4 py-3 text-right font-bold text-yellow-400">
                        {row.attendanceRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Attendance Correction & Audit Modal */}
      {correctingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-white">Correct Attendance Record</h2>
                <p className="text-xs text-zinc-400">
                  {typeof correctingRecord.employeeId === 'object'
                    ? correctingRecord.employeeId.name
                    : 'Employee'}{' '}
                  • {new Date(correctingRecord.date).toISOString().slice(0, 10)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCorrectingRecord(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCorrection} className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
                    Corrected Status *
                  </label>
                  <select
                    value={corrStatus}
                    onChange={(e) => setCorrStatus(e.target.value as MarkableStatus)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
                    Overtime Hours
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step="0.5"
                    value={corrOvertime}
                    onChange={(e) => setCorrOvertime(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
                  Correction Reason (Audit Log Required) *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="e.g. Supervisor verified site check-in sheet"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase text-zinc-400">
                  Notes
                </label>
                <input
                  type="text"
                  value={corrNotes}
                  onChange={(e) => setCorrNotes(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>

              {/* Audit Trail Preview */}
              {(correctingRecord.auditHistory ?? []).length > 0 && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <p className="mb-2 text-xs font-bold uppercase text-zinc-400">Audit Trail</p>
                  <div className="max-h-36 space-y-2 overflow-y-auto text-xs">
                    {correctingRecord.auditHistory.map((audit, idx) => (
                      <div key={audit._id ?? idx} className="border-l-2 border-yellow-400/50 pl-2.5">
                        <p className="font-semibold text-zinc-200">
                          {formatEnumLabel(audit.action)}:{' '}
                          {audit.previousStatus ? `${formatEnumLabel(audit.previousStatus)} -> ` : ''}
                          {formatEnumLabel(audit.newStatus)} ({audit.newOvertimeHours}h OT)
                        </p>
                        {audit.reason && <p className="text-zinc-400">Reason: {audit.reason}</p>}
                        <p className="text-[11px] text-zinc-500">{formatDate(audit.performedAt)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setCorrectingRecord(null)}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCorrection}
                  className="rounded-xl bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50"
                >
                  {isSavingCorrection ? 'Saving...' : 'Save Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Attendance Record"
        description={
          deleteTarget
            ? `Permanently delete attendance record for ${
                typeof deleteTarget.employeeId === 'object'
                  ? deleteTarget.employeeId.name
                  : 'Employee'
              } on ${new Date(deleteTarget.date).toISOString().slice(0, 10)}?`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          await attendanceService.delete(deleteTarget._id, force);
          setFeedback('Attendance record permanently deleted.');
          await loadData();
        }}
      />
    </div>
  );
}
