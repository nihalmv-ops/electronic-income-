import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Edit3,
  History,
  Printer,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { incomeService } from '../../services/incomeService';
import type { IncomeDetailResponse, PaymentMethod } from '../../types/income.types';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatEnumLabel,
} from '../../utils/formatters';

interface PaymentDetailModalProps {
  paymentId: string | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
  onOpenReceipt: (id: string) => void;
}

export function PaymentDetailModal({
  paymentId,
  onClose,
  onUpdated,
  onOpenReceipt,
}: PaymentDetailModalProps) {
  const [detail, setDetail] = useState<IncomeDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [mode, setMode] = useState<'view' | 'correct' | 'refund'>('view');
  const [corrAmount, setCorrAmount] = useState('');
  const [corrMethod, setCorrMethod] = useState<PaymentMethod>('cash');
  const [corrRef, setCorrRef] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [allowOverpay, setAllowOverpay] = useState(false);

  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!paymentId) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await incomeService.getById(paymentId);
      setDetail(res);
      setCorrAmount(String(res.payment.amount));
      setCorrMethod(res.payment.paymentMethod);
      setCorrRef(res.payment.transactionReference ?? '');
      setRefundAmount(
        String(Math.max(0, res.payment.amount - (res.payment.refundedAmount ?? 0)))
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Unable to load payment details.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    if (!paymentId) {
      setDetail(null);
      return;
    }
    setMode('view');
    setCorrReason('');
    setRefundReason('');
    setAllowOverpay(false);
    void loadDetail();
  }, [paymentId, loadDetail]);

  if (!paymentId) {
    return null;
  }

  const payment = detail?.payment;
  const remainingRefundable = payment
    ? Math.max(0, payment.amount - (payment.refundedAmount ?? 0))
    : 0;

  async function handleCorrectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentId) return;
    setErrorMessage(null);

    if (corrReason.trim().length < 3) {
      setErrorMessage('Please enter an authorization reason for this correction.');
      return;
    }

    setIsSubmitting(true);
    try {
      await incomeService.correct(paymentId, {
        amount: Number(corrAmount),
        paymentMethod: corrMethod,
        transactionReference: corrRef.trim(),
        allowOverpayment: allowOverpay,
        reason: corrReason.trim(),
      });
      onUpdated(`Authorized correction applied to ${payment?.receiptNumber ?? 'payment'}.`);
      setMode('view');
      void loadDetail();
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError ? error.message : 'Failed to apply correction.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRefundSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentId) return;
    setErrorMessage(null);

    if (!(Number(refundAmount) > 0)) {
      setErrorMessage('Refund amount must be greater than zero.');
      return;
    }
    if (refundReason.trim().length < 3) {
      setErrorMessage('Please enter an authorization reason for this refund.');
      return;
    }

    setIsSubmitting(true);
    try {
      await incomeService.refund(paymentId, {
        amount: Number(refundAmount),
        reason: refundReason.trim(),
      });
      onUpdated(`Refund processed for ${payment?.receiptNumber ?? 'payment'}.`);
      setMode('view');
      void loadDetail();
    } catch (error) {
      setErrorMessage(error instanceof ApiClientError ? error.message : 'Failed to process refund.');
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
            <h2 className="text-base font-bold text-white">Payment Audit &amp; Controls</h2>
            {payment && (
              <p className="font-mono text-xs text-yellow-400">
                {payment.receiptNumber} &bull; {payment.paymentId}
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

          {isLoading || !payment ? (
            <div className="h-48 animate-pulse rounded-xl bg-zinc-800" />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-zinc-400">Customer</p>
                  <p className="mt-0.5 font-semibold text-white">
                    {payment.customerId?.name ?? 'General'}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Work</p>
                  <p className="mt-0.5 font-mono font-semibold text-yellow-400">
                    {payment.workId?.workNumber ?? 'General'}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Amount</p>
                  <p className="mt-0.5 font-bold text-emerald-400">
                    {payment.entryType === 'refund' ? '-' : '+'}
                    {formatCurrency(payment.amount)}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-400">Payment Date</p>
                  <p className="mt-0.5 text-white">{formatDate(payment.paymentDate)}</p>
                </div>
                <div>
                  <p className="text-zinc-400">Method</p>
                  <p className="mt-0.5 text-white">{formatEnumLabel(payment.paymentMethod)}</p>
                </div>
                <div>
                  <p className="text-zinc-400">Refunded So Far</p>
                  <p className="mt-0.5 font-semibold text-rose-400">
                    {formatCurrency(payment.refundedAmount ?? 0)}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenReceipt(payment._id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Receipt &amp; PDF
                </button>

                {payment.entryType === 'payment' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMode(mode === 'correct' ? 'view' : 'correct')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Authorized Correction
                    </button>

                    {remainingRefundable > 0 && (
                      <button
                        type="button"
                        onClick={() => setMode(mode === 'refund' ? 'view' : 'refund')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Process Refund
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Authorized Correction Form */}
              {mode === 'correct' && (
                <form
                  onSubmit={handleCorrectSubmit}
                  className="space-y-3 rounded-xl border border-yellow-400/30 bg-yellow-400/5 p-4"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-yellow-300">
                    <ShieldAlert className="h-4 w-4" />
                    Authorized Payment Correction (Logged in Audit History)
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Amount</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={corrAmount}
                        onChange={(e) => setCorrAmount(e.target.value)}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Method</label>
                      <select
                        value={corrMethod}
                        onChange={(e) => setCorrMethod(e.target.value as PaymentMethod)}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                      >
                        <option value="cash">Cash</option>
                        <option value="upi">UPI</option>
                        <option value="bank_transfer">Bank Transfer</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Reference</label>
                      <input
                        type="text"
                        value={corrRef}
                        onChange={(e) => setCorrRef(e.target.value)}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={allowOverpay}
                      onChange={(e) => setAllowOverpay(e.target.checked)}
                      className="h-3.5 w-3.5 accent-yellow-400"
                    />
                    Authorize overpayment if new amount exceeds work balance
                  </label>
                  <input
                    type="text"
                    required
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    placeholder="Mandatory authorization reason for correction..."
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setMode('view')}
                      className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="rounded-lg bg-yellow-400 px-4 py-1.5 text-xs font-bold text-zinc-950"
                    >
                      {isSubmitting ? 'Saving...' : 'Save Correction'}
                    </button>
                  </div>
                </form>
              )}

              {/* Authorized Refund Form */}
              {mode === 'refund' && (
                <form
                  onSubmit={handleRefundSubmit}
                  className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                    <RotateCcw className="h-4 w-4" />
                    Process Authorized Refund (Max: {formatCurrency(remainingRefundable)})
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">Refund Amount</label>
                      <input
                        type="number"
                        min="0.01"
                        max={remainingRefundable}
                        step="0.01"
                        required
                        value={refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-zinc-400">
                        Authorization Reason
                      </label>
                      <input
                        type="text"
                        required
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="e.g. Cancelled spare part / duplicate transfer"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setMode('view')}
                      className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      {isSubmitting ? 'Processing...' : 'Confirm Refund'}
                    </button>
                  </div>
                </form>
              )}

              {/* Audit History */}
              <div>
                <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-zinc-400">
                  <History className="h-3.5 w-3.5 text-yellow-400" />
                  Payment Audit History
                </div>
                {!payment.auditHistory || payment.auditHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500">No audit entries logged.</p>
                ) : (
                  <div className="space-y-2">
                    {payment.auditHistory.map((entry, idx) => (
                      <div
                        key={entry._id ?? idx}
                        className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold uppercase text-yellow-400">
                            {entry.action}
                          </span>
                          <span className="text-zinc-500">
                            {formatDateTime(entry.performedAt)}
                          </span>
                        </div>
                        {entry.reason && (
                          <p className="mt-1 text-zinc-300">Reason: {entry.reason}</p>
                        )}
                        {entry.previousAmount !== undefined && entry.newAmount !== undefined && (
                          <p className="mt-0.5 text-zinc-400">
                            Amount: {formatCurrency(entry.previousAmount)} &rarr;{' '}
                            {formatCurrency(entry.newAmount)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
