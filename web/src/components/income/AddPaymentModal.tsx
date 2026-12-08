import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, AlertTriangle, Calendar, CreditCard, Hash, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { customerService } from '../../services/customerService';
import { incomeService } from '../../services/incomeService';
import type { CustomerListItem, CustomerWorkItem } from '../../types/customer.types';
import type { IncomeRecord, PaymentMethod } from '../../types/income.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../utils/formatters';

interface AddPaymentModalProps {
  isOpen: boolean;
  customers: CustomerListItem[];
  preselectedCustomerId?: string;
  preselectedWorkId?: string;
  onClose: () => void;
  onCreated: (payment: IncomeRecord) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AddPaymentModal({
  isOpen,
  customers,
  preselectedCustomerId,
  preselectedWorkId,
  onClose,
  onCreated,
}: AddPaymentModalProps) {
  const [customerId, setCustomerId] = useState('');
  const [customerWorks, setCustomerWorks] = useState<CustomerWorkItem[]>([]);
  const [isLoadingWorks, setIsLoadingWorks] = useState(false);
  const [workId, setWorkId] = useState('');

  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(getTodayDateString());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [transactionReference, setTransactionReference] = useState('');
  const [notes, setNotes] = useState('');

  const [allowOverpayment, setAllowOverpayment] = useState(false);
  const [overpaymentReason, setOverpaymentReason] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setCustomerId(preselectedCustomerId || '');
    setWorkId(preselectedWorkId || '');
    setAmount('');
    setPaymentDate(getTodayDateString());
    setPaymentMethod('cash');
    setTransactionReference('');
    setNotes('');
    setAllowOverpayment(false);
    setOverpaymentReason('');
    setIdempotencyKey(createIdempotencyKey());
  }, [isOpen, preselectedCustomerId, preselectedWorkId]);

  useEffect(() => {
    if (!isOpen || !customerId) {
      setCustomerWorks([]);
      return;
    }

    setIsLoadingWorks(true);
    void customerService
      .getWorks(customerId, 1, 100)
      .then((res) => {
        const eligible = res.items.filter((w) => w.status !== 'cancelled');
        setCustomerWorks(eligible);
        if (preselectedWorkId && eligible.some((w) => w._id === preselectedWorkId)) {
          setWorkId(preselectedWorkId);
        }
      })
      .catch(() => setCustomerWorks([]))
      .finally(() => setIsLoadingWorks(false));
  }, [isOpen, customerId, preselectedWorkId]);

  const selectedWork = useMemo(
    () => customerWorks.find((w) => w._id === workId) ?? null,
    [customerWorks, workId]
  );

  const numericAmount = Number(amount) || 0;
  const outstandingBalance = selectedWork
    ? Math.max(0, selectedWork.totalAmount - selectedWork.paidAmount)
    : 0;
  const isOverpaying = Boolean(selectedWork && numericAmount > outstandingBalance);
  const projectedRemaining = selectedWork
    ? Math.max(0, selectedWork.totalAmount - (selectedWork.paidAmount + numericAmount))
    : 0;

  if (!isOpen) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!customerId) {
      setErrorMessage('Please select a customer.');
      return;
    }
    if (!(numericAmount > 0)) {
      setErrorMessage('Payment amount must be greater than zero.');
      return;
    }
    if (isOverpaying && !allowOverpayment) {
      setErrorMessage(
        `Amount exceeds outstanding balance (${formatCurrency(
          outstandingBalance
        )}). Authorize overpayment below to continue.`
      );
      return;
    }
    if (isOverpaying && allowOverpayment && overpaymentReason.trim().length < 3) {
      setErrorMessage('Please enter an authorization reason for the overpayment.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await incomeService.create({
        customerId,
        workId: workId || undefined,
        amount: numericAmount,
        paymentDate: paymentDate ? new Date(`${paymentDate}T12:00:00`).toISOString() : undefined,
        paymentMethod,
        category: workId ? 'service_payment' : 'advance',
        transactionReference: transactionReference.trim() || undefined,
        idempotencyKey,
        allowOverpayment: isOverpaying && allowOverpayment,
        overpaymentReason:
          isOverpaying && allowOverpayment ? overpaymentReason.trim() : undefined,
        notes: notes.trim() || undefined,
      });

      onCreated(result.payment);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to record payment.'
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
      aria-labelledby="add-payment-title"
    >
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-yellow-400" />
            <div>
              <h2 id="add-payment-title" className="text-lg font-bold text-white">
                Record Customer Payment
              </h2>
              <p className="text-xs text-zinc-400">
                Supports partial instalments, multiple payments, and printable PDF receipts.
              </p>
            </div>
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
                <p className="text-[11px] font-semibold uppercase text-zinc-400">
                  Payment &amp; Receipt ID
                </p>
                <p className="font-mono text-xs font-bold text-yellow-300">
                  Auto-generated (PAY-XXXX / RCP-XXXX)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase text-zinc-400">Recorded Date</p>
                <p className="text-xs font-semibold text-white">{formatDate(new Date())}</p>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pay-customer"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Select Customer <span className="text-rose-400">*</span>
              </label>
              <select
                id="pay-customer"
                required
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setWorkId('');
                }}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
              >
                <option value="">Choose customer...</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.customerId} — {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pay-work" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Select Repair Work
              </label>
              <select
                id="pay-work"
                value={workId}
                disabled={!customerId || isLoadingWorks}
                onChange={(e) => setWorkId(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none disabled:opacity-50"
              >
                <option value="">
                  {isLoadingWorks
                    ? 'Loading repair works...'
                    : 'General / Advance Payment (No specific work)'}
                </option>
                {customerWorks.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.workNumber} — {w.title} (Bal: {formatCurrency(w.balanceAmount)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Selected Work Financial Summary */}
          {selectedWork && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-yellow-400">
                  {selectedWork.workNumber} &bull; {selectedWork.title}
                </span>
                <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                  {formatEnumLabel(selectedWork.paymentStatus)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <p className="text-[11px] text-zinc-400">Total Repair Bill</p>
                  <p className="text-sm font-bold text-white">
                    {formatCurrency(selectedWork.totalAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400">Previous Payments</p>
                  <p className="text-sm font-bold text-emerald-400">
                    {formatCurrency(selectedWork.paidAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400">Outstanding Balance</p>
                  <p className="text-sm font-bold text-amber-300">
                    {formatCurrency(outstandingBalance)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400">Balance After Payment</p>
                  <p className="text-sm font-bold text-yellow-400">
                    {formatCurrency(projectedRemaining)}
                  </p>
                </div>
              </div>

              {outstandingBalance > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(outstandingBalance))}
                  className="mt-3 text-xs font-semibold text-yellow-400 hover:underline"
                >
                  Fill remaining balance ({formatCurrency(outstandingBalance)})
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pay-amount" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Current Payment Amount <span className="text-rose-400">*</span>
              </label>
              <input
                id="pay-amount"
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

            <div>
              <label htmlFor="pay-date" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Payment Date <span className="text-rose-400">*</span>
              </label>
              <input
                id="pay-date"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pay-method" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Payment Method <span className="text-rose-400">*</span>
              </label>
              <select
                id="pay-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-yellow-400 focus:outline-none"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>

            <div>
              <label htmlFor="pay-ref" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Transaction Reference{' '}
                <span className="text-xs text-zinc-500">(UPI / NEFT / UTR)</span>
              </label>
              <input
                id="pay-ref"
                type="text"
                value={transactionReference}
                onChange={(e) => setTransactionReference(e.target.value)}
                placeholder="e.g. UPI-432198765"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>
          </div>

          {isOverpaying && (
            <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <p className="font-bold text-amber-300">Overpayment Detected</p>
                  <p className="mt-0.5">
                    The entered amount ({formatCurrency(numericAmount)}) exceeds the work&apos;s
                    outstanding balance ({formatCurrency(outstandingBalance)}).
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 font-semibold text-white">
                <input
                  type="checkbox"
                  checked={allowOverpayment}
                  onChange={(e) => setAllowOverpayment(e.target.checked)}
                  className="h-4 w-4 rounded accent-yellow-400"
                />
                <span>Explicitly authorize overpayment on this work</span>
              </label>

              {allowOverpayment && (
                <input
                  type="text"
                  value={overpaymentReason}
                  onChange={(e) => setOverpaymentReason(e.target.value)}
                  placeholder="Authorization reason (e.g. Advance credit for follow-up visit)..."
                  className="w-full rounded-lg border border-amber-500/40 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500"
                />
              )}
            </div>
          )}

          <div>
            <label htmlFor="pay-notes" className="mb-1.5 block text-sm font-medium text-zinc-300">
              Notes
            </label>
            <textarea
              id="pay-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Instalment note, collected by, remarks..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none"
            />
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
              {isSubmitting ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
