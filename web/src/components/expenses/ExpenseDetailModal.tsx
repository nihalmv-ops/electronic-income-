import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Download,
  ExternalLink,
  History,
  Paperclip,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { expenseService } from '../../services/expenseService';
import type { ExpenseRecord, WorkExpenseSummaryResponse } from '../../types/expense.types';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatEnumLabel,
} from '../../utils/formatters';

interface ExpenseDetailModalProps {
  expenseId: string | null;
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function ExpenseDetailModal({
  expenseId,
  onClose,
  onChanged,
}: ExpenseDetailModalProps) {
  const [expense, setExpense] = useState<ExpenseRecord | null>(null);
  const [workSummary, setWorkSummary] = useState<WorkExpenseSummaryResponse | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!expenseId) return;
    setIsLoading(true);
    setErrorMessage(null);
    setWorkSummary(null);
    setPreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    try {
      const res = await expenseService.getById(expenseId);
      setExpense(res.expense);

      if (res.expense.workId?._id) {
        const ws = await expenseService.getWorkSummary(res.expense.workId._id);
        setWorkSummary(ws);
      }

      if (
        res.expense.receiptAttachment &&
        res.expense.receiptAttachment.mimeType.startsWith('image/')
      ) {
        const blob = await expenseService.fetchReceiptBlob(res.expense._id, false);
        setPreviewObjectUrl(URL.createObjectURL(blob));
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load expense details.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [expenseId]);

  useEffect(() => {
    if (!expenseId) {
      setExpense(null);
      return;
    }
    void loadDetail();
    return () => {
      setPreviewObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [expenseId, loadDetail]);

  if (!expenseId) {
    return null;
  }

  async function handleReceiptAction(download: boolean) {
    if (!expense?.receiptAttachment) return;
    try {
      const blob = await expenseService.fetchReceiptBlob(expense._id, download);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = expense.receiptAttachment.originalName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setErrorMessage('Unable to open receipt file.');
    }
  }

  async function handleArchiveToggle() {
    if (!expense) return;
    setIsSubmitting(true);
    try {
      if (expense.isArchived) {
        await expenseService.restore(expense._id);
        onChanged(`Restored ${expense.expenseId} to active expenses.`);
      } else {
        await expenseService.archive(expense._id);
        onChanged(`Archived ${expense.expenseId}. Excluded from active reports.`);
      }
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to update archive status.'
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
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-white">Expense Details &amp; Audit</h2>
            {expense && (
              <p className="font-mono text-xs text-yellow-400">
                {expense.expenseId} &bull; {expense.categoryName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isLoading || !expense ? (
            <div className="h-52 animate-pulse rounded-xl bg-zinc-800" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 text-xs sm:grid-cols-3">
                <div className="col-span-2 sm:col-span-3">
                  <p className="text-zinc-400">Description</p>
                  <p className="mt-0.5 text-sm font-bold text-white">{expense.description}</p>
                </div>
                <div>
                  <p className="text-zinc-400">Amount</p>
                  <p className="mt-0.5 text-sm font-bold text-rose-400">
                    {formatCurrency(expense.amount)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Expense Date</p>
                  <p className="mt-0.5 text-white">{formatDate(expense.expenseDate)}</p>
                </div>
                <div>
                  <p className="text-zinc-400">Payment Method</p>
                  <p className="mt-0.5 text-white">{formatEnumLabel(expense.paymentMethod)}</p>
                </div>
                <div>
                  <p className="text-zinc-400">Vendor</p>
                  <p className="mt-0.5 text-white">{expense.vendorName || '—'}</p>
                </div>
                <div>
                  <p className="text-zinc-400">Bill Reference</p>
                  <p className="mt-0.5 font-mono text-zinc-300">
                    {expense.receiptReference || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Status</p>
                  <p className="mt-0.5 font-semibold text-white">
                    {expense.isArchived ? 'Archived' : 'Active'}
                  </p>
                </div>
              </div>

              {expense.notes && (
                <p className="text-xs text-zinc-300">
                  <strong className="text-zinc-400">Notes:</strong> {expense.notes}
                </p>
              )}

              {/* Job-level expense summary */}
              {workSummary && (
                <div className="rounded-xl border border-yellow-400/25 bg-yellow-400/5 p-4 text-xs">
                  <div className="mb-2 flex items-center gap-2 font-bold text-yellow-300">
                    <Wrench className="h-4 w-4" />
                    Job-Level Expense Summary ({workSummary.work.workNumber})
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div>
                      <p className="text-zinc-400">Est. Work Material</p>
                      <p className="font-semibold text-white">
                        {formatCurrency(workSummary.summary.workEstimatedMaterialCost)}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-400">Linked Material Bills</p>
                      <p className="font-semibold text-yellow-300">
                        {formatCurrency(workSummary.summary.linkedMaterialExpenses)}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-400">Reconciled Job Cost</p>
                      <p className="font-bold text-rose-400">
                        {formatCurrency(workSummary.summary.netJobExpenseCost)}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-400">Est. Gross Margin</p>
                      <p className="font-bold text-emerald-400">
                        {formatCurrency(workSummary.summary.estimatedGrossMargin)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Receipt Attachment */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Paperclip className="h-4 w-4 text-yellow-400" />
                    Receipt Attachment
                  </div>
                  {expense.receiptAttachment && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleReceiptAction(false)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReceiptAction(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-yellow-400 px-2.5 py-1 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </button>
                    </div>
                  )}
                </div>

                {!expense.receiptAttachment ? (
                  <p className="mt-2 text-xs text-zinc-500">No receipt file uploaded.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs text-zinc-400">
                      {expense.receiptAttachment.originalName} (
                      {Math.round(expense.receiptAttachment.sizeBytes / 1024)} KB)
                    </p>
                    {previewObjectUrl && (
                      <img
                        src={previewObjectUrl}
                        alt={expense.receiptAttachment.originalName}
                        className="max-h-64 rounded-lg border border-zinc-800 object-contain"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Audit History */}
              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-zinc-400">
                  <History className="h-3.5 w-3.5 text-yellow-400" />
                  Audit History
                </div>
                <div className="space-y-2">
                  {(expense.auditHistory ?? []).map((entry, idx) => (
                    <div
                      key={entry._id ?? idx}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex justify-between">
                        <span className="font-bold uppercase text-yellow-400">{entry.action}</span>
                        <span className="text-zinc-500">{formatDateTime(entry.performedAt)}</span>
                      </div>
                      {entry.reason && <p className="mt-1 text-zinc-300">{entry.reason}</p>}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleArchiveToggle()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
                    expense.isArchived
                      ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                      : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  }`}
                >
                  {expense.isArchived ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore Expense
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      Archive Expense
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
