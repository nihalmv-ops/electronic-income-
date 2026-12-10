import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { DeleteConfirmModal } from '../components/common/DeleteConfirmModal';
import { StatCard } from '../components/dashboard/StatCard';
import { EmployeeFormModal } from '../components/employees/EmployeeFormModal';
import { ApiClientError } from '../services/apiClient';
import { employeeService } from '../services/employeeService';
import type { EmployeeListItem } from '../types/payroll.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../utils/formatters';

export function EmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [salaryTypeFilter, setSalaryTypeFilter] = useState<'all' | 'monthly' | 'daily'>('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeListItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadEmployees = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const items = await employeeService.list({
        status: statusFilter,
        salaryType: salaryTypeFilter,
        search: debouncedSearch,
      });
      setEmployees(items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load employees.');
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, salaryTypeFilter, debouncedSearch]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  const metrics = useMemo(() => {
    let activeCount = 0;
    let monthlyCount = 0;
    let dailyCount = 0;
    let totalPendingSalary = 0;
    for (const emp of employees) {
      if (emp.isActive) activeCount += 1;
      if (emp.salaryType === 'monthly') monthlyCount += 1;
      else dailyCount += 1;
      totalPendingSalary += emp.pendingSalary ?? 0;
    }
    return {
      total: employees.length,
      activeCount,
      monthlyCount,
      dailyCount,
      totalPendingSalary,
    };
  }, [employees]);

  async function handleToggleStatus(emp: EmployeeListItem) {
    setError('');
    setFeedback('');
    try {
      const updated = await employeeService.updateStatus(emp._id, !emp.isActive);
      setFeedback(
        `${updated.name} (${updated.employeeCode}) marked as ${updated.isActive ? 'Active' : 'Inactive'}.`
      );
      await loadEmployees();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update employee status.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Employee Management</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Manage electricians, helpers, monthly salaries, daily wages, work history, and balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/attendance"
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            Mark Attendance
          </Link>
          <Link
            to="/salary-payments"
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
          >
            Payroll & Salaries
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditingEmployee(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-yellow-300"
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Employees Shown"
          value={String(metrics.total)}
          subtitle={`${metrics.activeCount} active in current list`}
          icon={Users}
          tone="slate"
        />
        <StatCard
          title="Monthly Salaried"
          value={String(metrics.monthlyCount)}
          subtitle="Fixed monthly pay structure"
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title="Daily Wage Staff"
          value={String(metrics.dailyCount)}
          subtitle="Paid per eligible working day"
          icon={Briefcase}
          tone="amber"
        />
        <StatCard
          title="Pending Salary Dues"
          value={formatCurrency(metrics.totalPendingSalary)}
          subtitle="Unpaid earned & current cycle"
          icon={Wallet}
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

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by employee ID (EMP-XXXX), name, phone, or address..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>

          <select
            value={salaryTypeFilter}
            onChange={(e) => setSalaryTypeFilter(e.target.value as 'all' | 'monthly' | 'daily')}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:border-yellow-400 focus:outline-none"
          >
            <option value="all">All Pay Types</option>
            <option value="monthly">Monthly Salary</option>
            <option value="daily">Daily Wage</option>
          </select>
        </div>
      </div>

      {/* Employee Directory Table */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-zinc-400">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center">
            <Users className="mx-auto h-10 w-10 text-zinc-600" />
            <p className="mt-3 text-sm font-semibold text-zinc-200">No employees matched</p>
            <p className="mt-1 text-xs text-zinc-500">
              Register your technicians and helpers to track attendance, jobs, and payroll.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-800 text-left text-sm">
              <thead className="bg-zinc-950 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role & Joining</th>
                  <th className="px-4 py-3">Pay Rate</th>
                  <th className="px-4 py-3 text-center">Repair Works</th>
                  <th className="px-4 py-3 text-right">Pending Salary</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {employees.map((emp) => (
                  <tr key={emp._id} className="transition hover:bg-zinc-950/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-yellow-400/15 px-2 py-0.5 text-xs font-bold text-yellow-400">
                          {emp.employeeCode}
                        </span>
                        <Link
                          to={`/employees/${emp._id}`}
                          className="font-semibold text-white hover:text-yellow-400"
                        >
                          {emp.name}
                        </Link>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">{emp.phone}</p>
                      {emp.address && (
                        <p className="text-xs text-zinc-500 truncate max-w-[220px]">
                          {emp.address}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="font-medium text-zinc-200">{formatEnumLabel(emp.role)}</p>
                      <p className="text-xs text-zinc-500">
                        Joined {formatDate(emp.joiningDate)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-white">
                        {formatCurrency(
                          emp.salaryType === 'monthly'
                            ? emp.monthlySalary || emp.baseSalary
                            : emp.dailyWage || emp.baseSalary
                        )}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {emp.salaryType === 'monthly' ? 'Per Month' : 'Per Day'}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      <p className="font-semibold text-white">{emp.assignedWorksCount ?? 0}</p>
                      <p className="text-xs text-emerald-400">
                        {emp.completedWorksCount ?? 0} completed
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <span
                        className={`font-bold ${
                          (emp.pendingSalary ?? 0) > 0 ? 'text-yellow-400' : 'text-zinc-400'
                        }`}
                      >
                        {formatCurrency(emp.pendingSalary ?? 0)}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          emp.isActive
                            ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border border-zinc-700 bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {emp.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/employees/${emp._id}`}
                          title="View Employee Profile"
                          className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          title="Edit Employee"
                          onClick={() => {
                            setEditingEmployee(emp);
                            setIsFormOpen(true);
                          }}
                          className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title={emp.isActive ? 'Deactivate Employee' : 'Activate Employee'}
                          onClick={() => void handleToggleStatus(emp)}
                          className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:border-yellow-400/50 hover:text-yellow-400"
                        >
                          {emp.isActive ? (
                            <ToggleRight className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <ToggleLeft className="h-4 w-4 text-zinc-500" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Delete Employee"
                          onClick={() => setDeleteTarget(emp)}
                          className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/10"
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
        )}
      </div>

      <EmployeeFormModal
        isOpen={isFormOpen}
        employee={editingEmployee}
        onClose={() => setIsFormOpen(false)}
        onSaved={(saved) => {
          setFeedback(
            editingEmployee
              ? `Updated ${saved.name} (${saved.employeeCode}).`
              : `Registered ${saved.name} (${saved.employeeCode}).`
          );
          void loadEmployees();
        }}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.employeeCode}` : 'Delete Employee'}
        description={
          deleteTarget
            ? `Permanently delete employee ${deleteTarget.name} (${deleteTarget.employeeCode})?`
            : ''
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (force) => {
          if (!deleteTarget) return;
          await employeeService.delete(deleteTarget._id, force);
          setFeedback(`Employee ${deleteTarget.employeeCode} permanently deleted.`);
          await loadEmployees();
        }}
      />
    </div>
  );
}
