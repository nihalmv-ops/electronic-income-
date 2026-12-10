import { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  onClose: () => void;
  onConfirm: (force: boolean) => Promise<void>;
}

export function DeleteConfirmModal({
  isOpen,
  title,
  description,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsDeleting(false);
      setConflictMessage(null);
      setErrorMessage(null);
    }
  }, [isOpen, title]);

  if (!isOpen) return null;

  async function handleAction(force: boolean) {
    setErrorMessage(null);
    setIsDeleting(true);
    try {
      await onConfirm(force);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409 && !force) {
          setConflictMessage(err.message);
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage('Failed to delete record. Please try again.');
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
              <Trash2 className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6 text-sm">
          <p className="text-zinc-300">{description}</p>

          {conflictMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-yellow-400/40 bg-yellow-400/10 p-3.5 text-xs text-yellow-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
              <div className="space-y-1">
                <p className="font-bold text-yellow-400">Linked Financial Records Detected</p>
                <p className="leading-relaxed text-zinc-200">{conflictMessage}</p>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-zinc-800 pt-4">
            <button
              type="button"
              disabled={isDeleting}
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            {!conflictMessage ? (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleAction(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            ) : (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleAction(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {isDeleting ? 'Deleting...' : 'Force Delete & Recalculate'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
