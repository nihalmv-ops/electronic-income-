import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { workService } from '../../services/workService';
import type { WorkRecord } from '../../types/work.types';

interface WorkStatusModalProps {
  work: WorkRecord | null;
  onClose: () => void;
  onSaved: (work: WorkRecord) => void;
  onRequestSettle?: (work: WorkRecord) => void;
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

export function WorkStatusModal({
  work,
  onClose,
  onSaved,
  onRequestSettle,
}: WorkStatusModalProps) {
  const [status, setStatus] = useState<
    'new' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
  >('new');
  const [actualStartDate, setActualStartDate] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [workingDays, setWorkingDays] = useState('0');
  const [openSettlementAfter, setOpenSettlementAfter] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!work) return;
    setStatus(work.status === 'pending' ? 'new' : work.status);
    setActualStartDate(toDateTimeInput(work.actualStartDate));
    setCompletedDate(toDateTimeInput(work.completedDate));
    setWorkingDays(String(work.workingDays ?? 0));
    setOpenSettlementAfter(true);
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
      if (status === 'completed' && openSettlementAfter && onRequestSettle) {
        onRequestSettle(response.work);
      }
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-yellow-400" />
            <div>
              <h2 id="status-modal-title" className="text-base font-bold text-white">
                Update Work Status
              </h2>
              <p className="font-mono text-xs text-yellow-400">{work.workNumber}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label htmlFor="status-select" className="mb-1.5 block text-sm font-medium text-zinc-300">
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
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
            >
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label htmlFor="status-start" className="mb-1 block text-xs font-medium text-zinc-400">
              Actual Start Date &amp; Time
            </label>
            <input
              id="status-start"
              type="datetime-local"
              value={actualStartDate}
              onChange={(e) => setActualStartDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
            />
          </div>

          {status === 'completed' && onRequestSettle && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-3 py-2.5 text-xs font-semibold text-yellow-300">
              <input
                type="checkbox"
                checked={openSettlementAfter}
                onChange={(e) => setOpenSettlementAfter(e.target.checked)}
                className="h-4 w-4 accent-yellow-400"
              />
              Open Income &amp; Expense settlement modal right after saving
            </label>
          )}

          <div>
            <label htmlFor="status-end" className="mb-1 block text-xs font-medium text-zinc-400">
              Completion Date &amp; Time
            </label>
            <input
              id="status-end"
              type="datetime-local"
              value={completedDate}
              onChange={(e) => setCompletedDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
            />
          </div>

          {status === 'completed' && onRequestSettle && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-3 py-2.5 text-xs font-semibold text-yellow-300">
              <input
                type="checkbox"
                checked={openSettlementAfter}
                onChange={(e) => setOpenSettlementAfter(e.target.checked)}
                className="h-4 w-4 accent-yellow-400"
              />
              Open Income &amp; Expense settlement modal right after saving
            </label>
          )}

          <div>
            <label htmlFor="status-days" className="mb-1 block text-xs font-medium text-zinc-400">
              Working Days
            </label>
            <input
              id="status-days"
              type="number"
              min={0}
              step="0.5"
              value={workingDays}
              onChange={(e) => setWorkingDays(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
            />
          </div>

          {status === 'completed' && onRequestSettle && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-3 py-2.5 text-xs font-semibold text-yellow-300">
              <input
                type="checkbox"
                checked={openSettlementAfter}
                onChange={(e) => setOpenSettlementAfter(e.target.checked)}
                className="h-4 w-4 accent-yellow-400"
              />
              Open Income &amp; Expense settlement modal right after saving
            </label>
          )}

          <div className="flex justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-60"
            >
              {isSubmitting ? 'Updating...' : 'Save Status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
