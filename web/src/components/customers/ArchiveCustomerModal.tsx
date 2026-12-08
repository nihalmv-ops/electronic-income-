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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isRestoring ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isRestoring ? <RotateCcw className="h-5 w-5" /> : <Archive className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="archive-modal-title" className="text-base font-bold text-navy-900">
                {isRestoring ? 'Restore Customer' : 'Archive Customer'}
              </h2>
              <p className="text-xs font-mono text-slate-500">{customer.customerId}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-600">
          {isRestoring ? (
            <>
              Restore <span className="font-semibold text-navy-900">{customer.name}</span> back to
              active customers?
            </>
          ) : (
            <>
              Archive <span className="font-semibold text-navy-900">{customer.name}</span>? All
              repair works and payment history for this customer will remain safely preserved.
            </>
          )}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60 ${
              isRestoring
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : 'bg-amber-600 hover:bg-amber-700'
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
