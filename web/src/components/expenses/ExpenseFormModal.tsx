import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  FileUp,
  Hash,
  Paperclip,
  X,
} from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { expenseService } from '../../services/expenseService';
import type { ExpenseCategoryItem, ExpenseRecord } from '../../types/expense.types';
import type { PaymentMethod } from '../../types/income.types';
import type { WorkRecord } from '../../types/work.types';
import { formatCurrency, formatDate } from '../../utils/formatters';

interface ExpenseFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialExpense?: ExpenseRecord | null;
  categories: ExpenseCategoryItem[];
  works: WorkRecord[];
  preselectedWorkId?: string;
  onOpenCategoryManager: () => void;
  onClose: () => void;
  onSaved: (expense: ExpenseRecord, materialWarning?: string) => void;
}

function toDateInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `exp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20';

export function ExpenseFormModal({
  isOpen,
  mode,
  initialExpense,
  categories,
  works,
  preselectedWorkId,
  onOpenCategoryManager,
  onClose,
  onSaved,
}: ExpenseFormModalProps) {
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(toDateInput());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [vendorName, setVendorName] = useState('');
  const [workId, setWorkId] = useState('');
  const [receiptReference, setReceiptReference] = useState('');
  const [notes, setNotes] = useState('');
  const [editReason, setEditReason] = useState('');

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [showDuplicateOption, setShowDuplicateOption] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setReceiptFile(null);
    setRemoveReceipt(false);
    setConfirmDuplicate(false);
    setShowDuplicateOption(false);
    setEditReason('');
    setIdempotencyKey(createIdempotencyKey());

    if (mode === 'edit' && initialExpense) {
      setCategory(initialExpense.category);
      setDescription(initialExpense.description || initialExpense.title);
      setAmount(String(initialExpense.amount));
      setExpenseDate(toDateInput(initialExpense.expenseDate));
      setPaymentMethod(initialExpense.paymentMethod);
      setVendorName(initialExpense.vendorName ?? '');
      setWorkId(initialExpense.workId?._id ?? '');
      setReceiptReference(initialExpense.receiptReference ?? '');
      setNotes(initialExpense.notes ?? '');
    } else {
      setCategory(categories[0]?.slug ?? 'electrical_materials');
      setDescription('');
      setAmount('');
      setExpenseDate(toDateInput());
      setPaymentMethod('cash');
      setVendorName('');
      setWorkId(preselectedWorkId ?? '');
      setReceiptReference('');
      setNotes('');
    }
  }, [isOpen, mode, initialExpense, categories, preselectedWorkId]);

  const selectedWork = useMemo(
    () => works.find((w) => w._id === workId) ?? null,
    [works, workId]
  );

  const isMaterialCategory =
    category === 'electrical_materials' || category === 'materials';

  if (!isOpen) {
    return null;
  }

  function handleFileChange(file: File | null) {
    setErrorMessage(null);
    if (!file) {
      setReceiptFile(null);
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setErrorMessage('Receipt file must be JPG, PNG, or PDF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Receipt file size cannot exceed 5 MB.');
      return;
    }
    setReceiptFile(file);
    setRemoveReceipt(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const numericAmount = Number(amount);
    if (!category) {
      setErrorMessage('Please select an expense category.');
      return;
    }
    if (description.trim().length < 2) {
      setErrorMessage('Expense description must be at least 2 characters.');
      return;
    }
    if (!(numericAmount > 0)) {
      setErrorMessage('Amount must be greater than zero.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        category,
        description: description.trim(),
        amount: numericAmount,
        expenseDate: expenseDate ? new Date(`${expenseDate}T12:00:00`).toISOString() : undefined,
        paymentMethod,
        vendorName: vendorName.trim(),
        workId: workId || '',
        receiptReference: receiptReference.trim(),
        notes: notes.trim(),
        idempotencyKey: mode === 'create' ? idempotencyKey : undefined,
        confirmDuplicate,
        removeReceipt,
        reason: editReason.trim() || undefined,
        receiptFile,
      };

      const res =
        mode === 'create'
          ? await expenseService.create(payload)
          : await expenseService.update(initialExpense!._id, payload);

      onSaved(res.expense, res.materialAccountingWarning);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
        if (error.status === 409 && error.message.includes('already recorded')) {
          setShowDuplicateOption(true);
        }
      } else {
        setErrorMessage('Unable to save expense record.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-6 py-4">
          <div>
            <h2 id="expense-modal-title" className="text-lg font-bold text-white">
              {mode === 'create' ? 'Record Business Expense' : 'Edit Expense Record'}
            </h2>
            <p className="text-xs text-zinc-400">
              {mode === 'create'
                ? 'Expense ID is assigned automatically with full audit history.'
                : `Updating ${initialExpense?.expenseId ?? ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-yellow-400/25 bg-yellow-400/5 p-3.5 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <Hash className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase text-zinc-400">Expense ID</p>
                <p className="font-mono text-xs font-bold text-yellow-300">
                  {mode === 'edit' && initialExpense
                    ? initialExpense.expenseId
                    : 'Auto-generated (EXP-XXXX)'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase text-zinc-400">Entry Date</p>
                <p className="text-xs font-semibold text-white">{formatDate(new Date())}</p>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
              {showDuplicateOption && (
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-semibold text-yellow-300">
                  <input
                    type="checkbox"
                    checked={confirmDuplicate}
                    onChange={(e) => setConfirmDuplicate(e.target.checked)}
                    className="h-4 w-4 rounded accent-yellow-400"
                  />
                  <span>Yes, this is an intentional separate expense with the same amount</span>
                </label>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="exp-category" className="block text-sm font-medium text-zinc-300">
                  Expense Category <span className="text-rose-400">*</span>
                </label>
                <button
                  type="button"
                  onClick={onOpenCategoryManager}
                  className="text-xs font-semibold text-yellow-400 hover:underline"
                >
                  Manage Categories
                </button>
              </div>
              <select
                id="exp-category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={INPUT_CLASS}
              >
                {categories.map((cat) => (
                  <option key={cat._id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-amount" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Amount <span className="text-rose-400">*</span>
              </label>
              <input
                id="exp-amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm font-semibold text-yellow-300 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exp-desc" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Description <span className="text-rose-400">*</span>
              </label>
              <input
                id="exp-desc"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. 3-Core Armoured Cable 50m & MCB Box"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="exp-date" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Expense Date <span className="text-rose-400">*</span>
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="exp-method" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Payment Method
              </label>
              <select
                id="exp-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className={INPUT_CLASS}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-vendor" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Vendor Name <span className="text-xs text-zinc-500">(Optional)</span>
              </label>
              <input
                id="exp-vendor"
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. Metro Electrical Distributors"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="exp-work" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Related Work ID <span className="text-xs text-zinc-500">(Optional)</span>
              </label>
              <select
                id="exp-work"
                value={workId}
                onChange={(e) => setWorkId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">General Business Expense (Not linked to a job)</option>
                {works.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.workNumber} — {w.title}
                  </option>
                ))}
              </select>
            </div>

            {selectedWork && isMaterialCategory && selectedWork.materialCost > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200 sm:col-span-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <p className="font-bold text-amber-300">Material Cost Reconciliation Notice</p>
                  <p className="mt-0.5">
                    {selectedWork.workNumber} already has an estimated internal material cost of{' '}
                    <strong>{formatCurrency(selectedWork.materialCost)}</strong>. Job-level
                    summaries use actual linked material receipts instead of the estimate so
                    material expenses are never double-counted.
                  </p>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="exp-ref" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Bill / Invoice Ref <span className="text-xs text-zinc-500">(Optional)</span>
              </label>
              <input
                id="exp-ref"
                type="text"
                value={receiptReference}
                onChange={(e) => setReceiptReference(e.target.value)}
                placeholder="e.g. INV-8834"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="exp-file" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Receipt Upload <span className="text-xs text-zinc-500">(JPG, PNG, PDF &bull; Max 5MB)</span>
              </label>
              <label
                htmlFor="exp-file"
                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-dashed border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-300 hover:border-yellow-400/60"
              >
                <span className="flex items-center gap-2 truncate">
                  <FileUp className="h-4 w-4 shrink-0 text-yellow-400" />
                  <span className="truncate">
                    {receiptFile
                      ? receiptFile.name
                      : initialExpense?.receiptAttachment && !removeReceipt
                        ? `Current: ${initialExpense.receiptAttachment.originalName}`
                        : 'Choose JPG, PNG, or PDF...'}
                  </span>
                </span>
                <input
                  id="exp-file"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                />
              </label>

              {mode === 'edit' && initialExpense?.receiptAttachment && !receiptFile && (
                <label className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
                  <input
                    type="checkbox"
                    checked={removeReceipt}
                    onChange={(e) => setRemoveReceipt(e.target.checked)}
                    className="h-3.5 w-3.5 accent-yellow-400"
                  />
                  <Paperclip className="h-3 w-3" />
                  Remove existing receipt attachment
                </label>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exp-notes" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Notes
              </label>
              <textarea
                id="exp-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional details, purchase remarks..."
                className={INPUT_CLASS}
              />
            </div>

            {mode === 'edit' && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="exp-reason"
                  className="mb-1.5 block text-sm font-medium text-zinc-300"
                >
                  Edit Reason <span className="text-xs text-zinc-500">(Logged in Audit History)</span>
                </label>
                <input
                  id="exp-reason"
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Reason for updating this expense..."
                  className={INPUT_CLASS}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-60"
            >
              {isSubmitting
                ? 'Saving...'
                : mode === 'create'
                  ? 'Record Expense'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
