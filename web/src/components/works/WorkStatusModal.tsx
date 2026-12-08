import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { workService } from '../../services/workService';
import type { WorkRecord } from '../../types/work.types';

interface WorkStatusModalProps {
  work: WorkRecord | null;
  onClose: () => void;
  onSaved: (work: WorkRecord) => void;
}

function toDateTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export function WorkStatusModal({ work, onClose, onSaved }: WorkStatusModalProps) {
  const [status, setStatus] = useState<'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'>('new');
  const [actualStartDate, setActualStartDate] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [workingDays, setWorkingDays] = useState('0');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!work) return;
    setStatus(work.status === 'pending' ? 'new' : work.status);
    setActualStartDate(toDateTimeInput(work.actualStartDate));
    setCompletedDate(toDateTimeInput(work.completedDate));
    setWorkingDays(String(work.workingDays ?? 0));
    setErrorMessage(null);
  }, [work]);

  if (!work) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!work) return;
    setErrorMessage(null);

    if (actualStartDate && completedDate && new Date(completedDate) < new Date(actualStartDate)) {
      setErrorMessage('Completion date cannot be earlier than actual start date.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await workService.updateStatus(work._id, {
        status,
        actualStartDate: actualStartDate ? new Date(actualStartDate).toISOString() : undefined,
        completedDate: completedDate ? new Date(completedDate).toISOString() : undefined,
        workingDays: Number(workingDays) || 0,
      });
      onSaved(response.work);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update work status.'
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
      aria-labelledby="status-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-navy-800" />
            <div>
              <h2 id="status-modal-title" className="text-base font-bold text-navy-900">
                Update Work Status
              </h2>
              <p className="font-mono text-xs text-slate-500">{work.workNumber}</p>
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

          <div>
            <label htmlFor="status-select" className="mb-1.5 block text-sm font-medium text-slate-700">
              Status
            </label>
            <select
              id="status-select"
              value={status}
              onChange={(e) =>
                setStatus(
                  e.target.value as 'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label htmlFor="status-start" className="mb-1 block text-xs font-medium text-slate-600">
              Actual Start Date &amp; Time
            </label>
            <input
              id="status-start"
              type="datetime-local"
              value={actualStartDate}
              onChange={(e) => setActualStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="status-end" className="mb-1 block text-xs font-medium text-slate-600">
              Completion Date &amp; Time
            </label>
            <input
              id="status-end"
              type="datetime-local"
              value={completedDate}
              onChange={(e) => setCompletedDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="status-days" className="mb-1 block text-xs font-medium text-slate-600">
              Working Days
            </label>
            <input
              id="status-days"
              type="number"
              min={0}
              step="0.5"
              value={workingDays}
              onChange={(e) => setWorkingDays(e.target.value)}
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
              {isSubmitting ? 'Updating...' : 'Save Status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
