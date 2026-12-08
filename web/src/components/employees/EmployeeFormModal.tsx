import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import {
  employeeService,
  type CreateEmployeePayload,
} from '../../services/employeeService';
import type { EmployeeListItem } from '../../types/payroll.types';

interface EmployeeFormModalProps {
  isOpen: boolean;
  employee?: EmployeeListItem | null;
  onClose: () => void;
  onSaved: (employee: EmployeeListItem) => void;
}

function toInputDate(iso?: string): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

export function EmployeeFormModal({
  isOpen,
  employee,
  onClose,
  onSaved,
}: EmployeeFormModalProps) {
  const isEdit = Boolean(employee);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [role, setRole] = useState<'electrician' | 'senior_electrician' | 'helper' | 'technician'>(
    'electrician'
  );
  const [salaryType, setSalaryType] = useState<'monthly' | 'daily'>('monthly');
  const [monthlySalary, setMonthlySalary] = useState('');
  const [dailyWage, setDailyWage] = useState('');
  const [joiningDate, setJoiningDate] = useState(toInputDate());
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (employee) {
      setName(employee.name);
      setPhone(employee.phone);
      setEmail(employee.email ?? '');
      setAddress(employee.address ?? '');
      setRole(employee.role);
      setSalaryType(employee.salaryType);
      setMonthlySalary(
        String(
          employee.monthlySalary || (employee.salaryType === 'monthly' ? employee.baseSalary : 0)
        )
      );
      setDailyWage(
        String(employee.dailyWage || (employee.salaryType === 'daily' ? employee.baseSalary : 0))
      );
      setJoiningDate(toInputDate(employee.joiningDate));
      setIsActive(employee.isActive);
      setNotes(employee.notes ?? '');
    } else {
      setName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setRole('electrician');
      setSalaryType('monthly');
      setMonthlySalary('18000');
      setDailyWage('750');
      setJoiningDate(toInputDate());
      setIsActive(true);
      setNotes('');
    }
    setError('');
  }, [employee, isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');

    const monthlyVal = Number(monthlySalary || 0);
    const dailyVal = Number(dailyWage || 0);
    const primaryAmount = salaryType === 'monthly' ? monthlyVal : dailyVal;

    if (!Number.isFinite(primaryAmount) || primaryAmount < 0) {
      setError('Enter a valid non-negative salary or daily wage amount.');
      return;
    }

    const payload: CreateEmployeePayload = {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      role,
      salaryType,
      monthlySalary: salaryType === 'monthly' ? monthlyVal : Number(monthlySalary || 0),
      dailyWage: salaryType === 'daily' ? dailyVal : Number(dailyWage || 0),
      baseSalary: primaryAmount,
      joiningDate,
      isActive,
      notes: notes.trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      const saved = isEdit && employee
        ? await employeeService.update(employee._id, payload)
        : await employeeService.create(payload);
      onSaved(saved);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to save employee record.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              {isEdit ? `Edit Employee • ${employee?.employeeCode}` : 'Register New Employee'}
            </h2>
            <p className="text-xs text-zinc-400">
              {isEdit
                ? 'Update staff details, pay model, and active status.'
                : 'Employee ID (EMP-XXXX) is automatically assigned upon saving.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Kumar"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Phone Number *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Role
              </label>
              <select
                value={role}
                onChange={(e) =>
                  setRole(
                    e.target.value as
                      | 'electrician'
                      | 'senior_electrician'
                      | 'helper'
                      | 'technician'
                  )
                }
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              >
                <option value="senior_electrician">Senior Electrician</option>
                <option value="electrician">Electrician</option>
                <option value="technician">Technician</option>
                <option value="helper">Helper</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Joining Date *
              </label>
              <input
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Salary Type *
              </label>
              <select
                value={salaryType}
                onChange={(e) => setSalaryType(e.target.value as 'monthly' | 'daily')}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              >
                <option value="monthly">Monthly Salary</option>
                <option value="daily">Daily Wage</option>
              </select>
            </div>

            {salaryType === 'monthly' ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Monthly Salary (INR) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={monthlySalary}
                  onChange={(e) => setMonthlySalary(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Daily Wage (INR) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={dailyWage}
                  onChange={(e) => setDailyWage(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="employee@domain.com"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Status
              </label>
              <select
                value={isActive ? 'active' : 'inactive'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Residential street / area / city"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Skills, license details, emergency contact..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300 disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Register Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
