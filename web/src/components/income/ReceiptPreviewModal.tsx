import { useEffect, useState } from 'react';
import { Download, ExternalLink, Printer, X, Zap } from 'lucide-react';
import { incomeService } from '../../services/incomeService';
import type { PrintableReceiptData } from '../../types/income.types';
import { formatCurrency, formatDate, formatEnumLabel } from '../../utils/formatters';

interface ReceiptPreviewModalProps {
  paymentId: string | null;
  onClose: () => void;
}

export function ReceiptPreviewModal({ paymentId, onClose }: ReceiptPreviewModalProps) {
  const [receipt, setReceipt] = useState<PrintableReceiptData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!paymentId) {
      setReceipt(null);
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    void incomeService
      .getReceipt(paymentId)
      .then(setReceipt)
      .catch(() => setErrorMessage('Unable to load receipt preview.'))
      .finally(() => setIsLoading(false));
  }, [paymentId]);

  if (!paymentId) {
    return null;
  }

  async function handlePdfAction(action: 'download' | 'open') {
    if (!paymentId || !receipt) return;
    setIsDownloadingPdf(true);
    setErrorMessage(null);
    try {
      const blob = await incomeService.fetchReceiptPdfBlob(paymentId);
      const url = URL.createObjectURL(blob);
      if (action === 'open') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${receipt.payment.receiptNumber}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setErrorMessage('Failed to download PDF receipt.');
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  const isRefund = receipt?.payment.entryType === 'refund';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-yellow-400" />
            <h2 id="receipt-modal-title" className="text-base font-bold text-white">
              Printable Payment Receipt
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {receipt && (
              <>
                <button
                  type="button"
                  disabled={isDownloadingPdf}
                  onClick={() => void handlePdfAction('open')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-yellow-400/50 hover:text-yellow-400 disabled:opacity-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Print PDF
                </button>
                <button
                  type="button"
                  disabled={isDownloadingPdf}
                  onClick={() => void handlePdfAction('download')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isDownloadingPdf ? 'Generating...' : 'Download PDF'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt preview"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6">
          {errorMessage && (
            <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {errorMessage}
            </div>
          )}

          {isLoading || !receipt ? (
            <div className="h-80 animate-pulse rounded-xl bg-zinc-800" />
          ) : (
            /* Printable paper preview */
            <div className="overflow-hidden rounded-xl border border-zinc-700 bg-white text-zinc-900 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b-4 border-yellow-400 bg-zinc-950 px-6 py-5 text-white">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-yellow-400 text-zinc-950">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-yellow-400">{receipt.business.name}</h3>
                    <p className="text-xs text-zinc-300">
                      {receipt.business.address} &bull; {receipt.business.phone}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    {isRefund ? 'Refund Receipt' : 'Payment Receipt'}
                  </p>
                  <p className="font-mono text-base font-bold text-yellow-400">
                    {receipt.payment.receiptNumber}
                  </p>
                </div>
              </div>

              <div className="space-y-5 p-6 text-sm">
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="font-semibold text-zinc-500">Payment ID</p>
                    <p className="font-mono font-bold text-zinc-900">{receipt.payment.paymentId}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-500">Payment Date</p>
                    <p className="font-semibold text-zinc-900">
                      {formatDate(receipt.payment.paymentDate)}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-500">Method</p>
                    <p className="font-semibold text-zinc-900">
                      {formatEnumLabel(receipt.payment.paymentMethod)}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-500">Reference</p>
                    <p className="font-mono text-zinc-800">
                      {receipt.payment.transactionReference || 'N/A'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-zinc-500">Customer</p>
                    <p className="mt-1 font-bold text-zinc-900">
                      {receipt.customer?.name || 'Walk-in Customer'}
                    </p>
                    <p className="text-xs text-zinc-600">
                      {receipt.customer?.customerId} &bull; {receipt.customer?.phone}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600">{receipt.customer?.address}</p>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-zinc-500">Repair Work</p>
                    <p className="mt-1 font-bold text-zinc-900">
                      {receipt.work
                        ? `${receipt.work.workNumber} — ${receipt.work.title}`
                        : 'General Service / Advance'}
                    </p>
                    {receipt.work && (
                      <p className="mt-0.5 text-xs text-zinc-600">{receipt.work.locationAddress}</p>
                    )}
                  </div>
                </div>

                <div className="overflow-hidden rounded-lg border border-zinc-200">
                  <div className="flex justify-between bg-zinc-900 px-4 py-2 text-xs font-bold text-yellow-400">
                    <span>FINANCIAL SUMMARY</span>
                    <span>AMOUNT</span>
                  </div>
                  <div className="divide-y divide-zinc-200 text-sm">
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-zinc-600">Total Repair Bill</span>
                      <span className="font-semibold text-zinc-900">
                        {formatCurrency(receipt.financials.totalBill)}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-zinc-600">Previous Payments Received</span>
                      <span className="font-semibold text-zinc-900">
                        {formatCurrency(receipt.financials.previousPayments)}
                      </span>
                    </div>
                    <div className="flex justify-between bg-yellow-50 px-4 py-2.5 font-bold">
                      <span className="text-zinc-900">
                        {isRefund ? 'Current Refund Amount' : 'Current Payment Received'}
                      </span>
                      <span className={isRefund ? 'text-rose-700' : 'text-emerald-700'}>
                        {isRefund ? '-' : ''}
                        {formatCurrency(receipt.financials.currentPayment)}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5 font-bold">
                      <span className="text-zinc-900">Remaining Outstanding Balance</span>
                      <span className="text-zinc-900">
                        {formatCurrency(receipt.financials.remainingBalance)}
                      </span>
                    </div>
                  </div>
                </div>

                {receipt.payment.notes && (
                  <p className="text-xs text-zinc-600">
                    <strong>Notes:</strong> {receipt.payment.notes}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
