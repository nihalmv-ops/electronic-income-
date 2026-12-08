import { Archive, RotateCcw, X } from 'lucide-react';
import type { CustomerRecord } from '../../types/customer.types';

interface ArchiveCustomerModalProps {
  customer: CustomerRecord | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ArchiveCustomerModal({
  customer,
  isSubmitting,
  onCancel,
  onConfirm,
}: ArchiveCustomerModalProps) {
  if (!customer) {
    return null;
  }

  const isRestoring = customer.isArchived;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                isRestoring
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {isRestoring ? <RotateCcw className="h-5 w-5" /> : <Archive className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="archive-modal-title" className="text-base font-bold text-white">
                {isRestoring ? 'Restore Customer' : 'Archive Customer'}
              </h2>
              <p className="font-mono text-xs text-yellow-400">{customer.customerId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-zinc-300">
          {isRestoring ? (
            <>
              Restore <span className="font-semibold text-white">{customer.name}</span> back to
              active customers?
            </>
          ) : (
            <>
              Archive <span className="font-semibold text-white">{customer.name}</span>? All
              repair works and payment history for this customer will remain safely preserved.
            </>
          )}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition disabled:opacity-60 ${
              isRestoring
                ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                : 'bg-yellow-400 text-zinc-950 hover:bg-yellow-300'
            }`}
          >
            {isSubmitting
              ? isRestoring
                ? 'Restoring...'
                : 'Archiving...'
              : isRestoring
                ? 'Restore Customer'
                : 'Archive Customer'}
          </button>
        </div>
      </div>
    </div>
  );
}
