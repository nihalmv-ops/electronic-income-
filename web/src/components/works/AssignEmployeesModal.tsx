import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Users, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { workService } from '../../services/workService';
import type { EmployeeSummary, WorkRecord } from '../../types/work.types';
import { formatEnumLabel } from '../../utils/formatters';

interface AssignEmployeesModalProps {
  work: WorkRecord | null;
  employees: EmployeeSummary[];
  onClose: () => void;
  onSaved: (work: WorkRecord) => void;
}

export function AssignEmployeesModal({
  work,
  employees,
  onClose,
  onSaved,
}: AssignEmployeesModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!work) return;
    setSelectedIds(work.assignedEmployeeIds.map((e) => e._id));
    setNotes('');
    setErrorMessage(null);
  }, [work]);

  if (!work) {
    return null;
  }

  function toggleEmployee(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!work) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await workService.assignEmployees(work._id, {
        employeeIds: selectedIds,
        notes: notes.trim() || undefined,
      });
      onSaved(response.work);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update employee assignments.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-navy-800" />
            <div>
              <h2 id="assign-modal-title" className="text-base font-bold text-navy-900">
                Assign Employees
              </h2>
              <p className="font-mono text-xs text-slate-500">
                {work.workNumber} &bull; {work.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {employees.length === 0 ? (
            <p className="text-sm text-slate-500">
              No active employees available. Add technicians from the New/Edit Repair Work form.
            </p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {employees.map((emp) => {
                const checked = selectedIds.includes(emp._id);
                return (
                  <label
                    key={emp._id}
                    className={`flex cursor-pointer items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm transition ${
                      checked
                        ? 'border-navy-700 bg-navy-50 text-navy-900'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEmployee(emp._id)}
                        className="h-4 w-4 rounded border-slate-300 text-navy-800"
                      />
                      <div>
                        <p className="font-semibold">{emp.name}</p>
                        <p className="text-xs text-slate-500">
                          {emp.employeeCode} &bull; {formatEnumLabel(emp.role)}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          <div>
            <label htmlFor="assign-notes" className="mb-1 block text-xs font-medium text-slate-600">
              Assignment Note (Optional)
            </label>
            <input
              id="assign-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Lead technician for main panel inspection"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-navy-800 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-900 disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : 'Update Assignments'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
