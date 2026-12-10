import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { expenseService } from '../../services/expenseService';
import { incomeService } from '../../services/incomeService';
import { workService } from '../../services/workService';
import type { ExpenseCategoryItem } from '../../types/expense.types';
import type { PaymentMethod } from '../../types/income.types';
import type { WorkRecord } from '../../types/work.types';
import { formatCurrency } from '../../utils/formatters';

interface ExpenseDraftLine {
  id: string;
  category: string;
  description: string;
  amount: string;
  paymentMethod: PaymentMethod;
  vendorName: string;
}

interface WorkSettlementModalProps {
  work: WorkRecord | null;
  onClose: () => void;
  onCompleted: (message: string, createdIncomeId?: string) => void;
}

const FALLBACK_CATEGORIES: Array<{ slug: string; name: string }> = [
  { slug: 'electrical_materials', name: 'Electrical materials' },
  { slug: 'petrol_and_transportation', name: 'Petrol and transportation' },
  { slug: 'tools_and_equipment', name: 'Tools and equipment' },
  { slug: 'maintenance', name: 'Maintenance' },
  { slug: 'other_expenses', name: 'Other expenses' },
];

export function WorkSettlementModal({
  work,
  onClose,
  onCompleted,
}: WorkSettlementModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [markCompleted, setMarkCompleted] = useState(true);

  // Income State
  const [recordIncome, setRecordIncome] = useState(true);
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeMethod, setIncomeMethod] = useState<PaymentMethod>('cash');
  const [incomeDate, setIncomeDate] = useState(todayIso);
  const [incomeRef, setIncomeRef] = useState('');
  const [incomeNotes, setIncomeNotes] = useState('');
  const [allowOverpayment, setAllowOverpayment] = useState(false);

  // Expense State
  const [categories, setCategories] = useState<ExpenseCategoryItem[]>([]);
  const [existingLinkedMat, setExistingLinkedMat] = useState(0);
  const [existingLinkedOther, setExistingLinkedOther] = useState(0);
  const [expenseLines, setExpenseLines] = useState<ExpenseDraftLine[]>([]);
  const [expenseDate, setExpenseDate] = useState(todayIso);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!work) return;
    setMarkCompleted(work.status !== 'completed');
    const bal = work.balanceAmount > 0 ? work.balanceAmount : 0;
    setRecordIncome(bal > 0);
    setIncomeAmount(bal > 0 ? String(bal) : '');
    setIncomeMethod('cash');
    setIncomeDate(todayIso);
    setIncomeRef('');
    setIncomeNotes('');
    setAllowOverpayment(false);
    setExpenseDate(todayIso);
    setErrorMessage(null);

    // Preload categories & any existing linked expenses for accurate live preview
    Promise.all([
      expenseService.listCategories(false).catch(() => []),
      expenseService.getWorkSummary(work._id).catch(() => null),
    ]).then(([cats, workExp]) => {
      setCategories(cats);
      const linkedMat = workExp?.summary.linkedMaterialExpenses ?? work.profitSummary?.linkedMaterialExpenses ?? 0;
      const linkedOther = workExp?.summary.linkedOtherExpenses ?? work.profitSummary?.linkedOtherExpenses ?? 0;
      setExistingLinkedMat(linkedMat);
      setExistingLinkedOther(linkedOther);

      // If no material expense was logged yet and work has an internal materialCost, add one helpful draft line
      if (linkedMat === 0 && work.materialCost > 0) {
        setExpenseLines([
          {
            id: `exp-init-${Date.now()}`,
            category: 'electrical_materials',
            description: `Materials for ${work.workNumber} (${work.title})`,
            amount: String(work.materialCost),
            paymentMethod: 'cash',
            vendorName: '',
          },
        ]);
      } else {
        setExpenseLines([]);
      }
    });
  }, [work, todayIso]);

  const categoryOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c) => ({ slug: c.slug, name: c.name }));
    }
    return FALLBACK_CATEGORIES;
  }, [categories]);

  const liveMetrics = useMemo(() => {
    if (!work) {
      return {
        newIncome: 0,
        totalIncomeAfter: 0,
        newMaterialExp: 0,
        newOtherExp: 0,
        totalCostAfter: 0,
        billedProfitAfter: 0,
        cashProfitAfter: 0,
      };
    }

    const parsedIncome = recordIncome ? Math.max(0, Number(incomeAmount || 0) || 0) : 0;
    const totalIncomeAfter = work.paidAmount + parsedIncome;

    let newMatExp = 0;
    let newOtherExp = 0;
    for (const line of expenseLines) {
      const amt = Math.max(0, Number(line.amount || 0) || 0);
      if (line.category === 'electrical_materials' || line.category === 'materials') {
        newMatExp += amt;
      } else {
        newOtherExp += amt;
      }
    }

    const totalLinkedMatAfter = existingLinkedMat + newMatExp;
    const totalLinkedOtherAfter = existingLinkedOther + newOtherExp;
    const effectiveMatCost = totalLinkedMatAfter > 0 ? totalLinkedMatAfter : work.materialCost;
    const totalCostAfter = effectiveMatCost + totalLinkedOtherAfter;

    return {
      newIncome: parsedIncome,
      totalIncomeAfter,
      newMaterialExp: newMatExp,
      newOtherExp: newOtherExp,
      totalCostAfter,
      billedProfitAfter: work.totalAmount - totalCostAfter,
      cashProfitAfter: totalIncomeAfter - totalCostAfter,
    };
  }, [work, recordIncome, incomeAmount, expenseLines, existingLinkedMat, existingLinkedOther]);

  if (!work) return null;

  function addExpenseLine(presetCategory = 'petrol_and_transportation', presetDesc = '') {
    setExpenseLines((prev) => [
      ...prev,
      {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category: presetCategory,
        description: presetDesc,
        amount: '',
        paymentMethod: 'cash',
        vendorName: '',
      },
    ]);
  }

  function updateExpenseLine(id: string, patch: Partial<ExpenseDraftLine>) {
    setExpenseLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function removeExpenseLine(id: string) {
    setExpenseLines((prev) => prev.filter((line) => line.id !== id));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!work) return;
    setErrorMessage(null);

    if (recordIncome) {
      const amt = Number(incomeAmount || 0);
      if (!Number.isFinite(amt) || amt <= 0) {
        setErrorMessage('Enter a valid customer payment amount greater than zero (or uncheck Income).');
        return;
      }
      if (amt > work.balanceAmount && !allowOverpayment) {
        setErrorMessage(
          `Payment amount (${formatCurrency(amt)}) exceeds pending balance (${formatCurrency(
            work.balanceAmount
          )}). Check "Authorize overpayment" if intentional.`
        );
        return;
      }
    }

    for (const line of expenseLines) {
      const amt = Number(line.amount || 0);
      if (amt > 0 && line.description.trim().length < 2) {
        setErrorMessage('Please enter a description for every expense row with an amount.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const actionsDone: string[] = [];
      let createdIncomeId: string | undefined;

      // 1. Mark completed if requested and not yet completed
      if (markCompleted && work.status !== 'completed') {
        await workService.updateStatus(work._id, {
          status: 'completed',
          completedDate: new Date().toISOString(),
          workingDays: work.workingDays || 1,
        });
        actionsDone.push('marked Completed');
      }

      // 2. Record customer payment received -> Income
      if (recordIncome && liveMetrics.newIncome > 0 && work.customerId?._id) {
        const payRes = await incomeService.create({
          customerId: work.customerId._id,
          workId: work._id,
          amount: liveMetrics.newIncome,
          paymentDate: incomeDate ? `${incomeDate}T12:00:00.000Z` : undefined,
          paymentMethod: incomeMethod,
          category: 'service_payment',
          transactionReference: incomeRef.trim() || undefined,
          notes: incomeNotes.trim() || `Work settlement for ${work.workNumber}`,
          allowOverpayment: liveMetrics.newIncome > work.balanceAmount && allowOverpayment,
          overpaymentReason:
            liveMetrics.newIncome > work.balanceAmount && allowOverpayment
              ? 'Authorized during work completion settlement'
              : undefined,
          idempotencyKey: `wrk-settle-inc-${work._id}-${Date.now()}`,
        });
        createdIncomeId = payRes.payment._id;
        actionsDone.push(`recorded Income ${formatCurrency(liveMetrics.newIncome)}`);
      }

      // 3. Record any job expenses -> Expense
      let savedExpCount = 0;
      let savedExpTotal = 0;
      for (const line of expenseLines) {
        const amt = Number(line.amount || 0);
        if (!Number.isFinite(amt) || amt <= 0) continue;
        await expenseService.create({
          category: line.category,
          description: line.description.trim(),
          amount: amt,
          expenseDate: expenseDate ? `${expenseDate}T12:00:00.000Z` : undefined,
          paymentMethod: line.paymentMethod,
          vendorName: line.vendorName.trim() || undefined,
          workId: work._id,
          confirmDuplicate: true,
          idempotencyKey: `wrk-settle-exp-${work._id}-${line.id}`,
        });
        savedExpCount += 1;
        savedExpTotal += amt;
      }

      if (savedExpCount > 0) {
        actionsDone.push(`logged ${savedExpCount} Expense (${formatCurrency(savedExpTotal)})`);
      }

      if (actionsDone.length === 0) {
        setErrorMessage('Select at least one action: complete work, record income, or add expense.');
        setIsSubmitting(false);
        return;
      }

      onCompleted(
        `${work.workNumber}: ${actionsDone.join(', ')}. Net profit: ${formatCurrency(
          liveMetrics.cashProfitAfter
        )}.`,
        createdIncomeId
      );
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Unable to save work income & expense.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                Complete Client Work &bull; Income &amp; Expense
              </h2>
              <p className="text-xs text-zinc-400">
                <span className="font-mono font-bold text-yellow-400">{work.workNumber}</span> &bull;{' '}
                {work.title} &bull; Client:{' '}
                <strong className="text-zinc-200">{work.customerId?.name || 'Customer'}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Top Bill Snapshot + Complete Toggle */}
          <div className="grid gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] text-zinc-400">Customer Bill</p>
              <p className="text-base font-bold text-white">{formatCurrency(work.totalAmount)}</p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Already Received</p>
              <p className="text-base font-bold text-emerald-400">
                {formatCurrency(work.paidAmount)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Pending Balance</p>
              <p className="text-base font-bold text-yellow-400">
                {formatCurrency(work.balanceAmount)}
              </p>
            </div>
            <div className="flex items-center">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:border-emerald-500/40">
                <input
                  type="checkbox"
                  checked={markCompleted}
                  disabled={work.status === 'completed'}
                  onChange={(e) => setMarkCompleted(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>
                  {work.status === 'completed' ? 'Already Completed' : 'Mark Work Completed'}
                </span>
              </label>
            </div>
          </div>

          {/* 1. CLIENT INCOME SECTION */}
          <div className="rounded-xl border border-emerald-500/25 bg-zinc-950/70 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">1. Client Income (Payment Received)</h3>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-300">
                <input
                  type="checkbox"
                  checked={recordIncome}
                  onChange={(e) => setRecordIncome(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                Record Income Now
              </label>
            </div>

            {recordIncome && (
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
                    Amount (INR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={incomeAmount}
                    onChange={(e) => setIncomeAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-bold text-emerald-400 focus:border-yellow-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
                    Payment Method
                  </label>
                  <select
                    value={incomeMethod}
                    onChange={(e) => setIncomeMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="card">Card</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
                    Date
                  </label>
                  <input
                    type="date"
                    value={incomeDate}
                    onChange={(e) => setIncomeDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-zinc-400">
                    Ref / Note
                  </label>
                  <input
                    type="text"
                    value={incomeRef}
                    onChange={(e) => setIncomeRef(e.target.value)}
                    placeholder="UPI ID / Note"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>
                {Number(incomeAmount || 0) > work.balanceAmount && (
                  <div className="sm:col-span-4">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-amber-300">
                      <input
                        type="checkbox"
                        checked={allowOverpayment}
                        onChange={(e) => setAllowOverpayment(e.target.checked)}
                        className="accent-yellow-400"
                      />
                      Authorize amount above pending balance ({formatCurrency(work.balanceAmount)})
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. WORK EXPENSE SECTION */}
          <div className="rounded-xl border border-rose-500/25 bg-zinc-950/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-rose-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    2. Work Expenses (Materials, Transport, Tools, Labour)
                  </h3>
                  {(existingLinkedMat > 0 || existingLinkedOther > 0) && (
                    <p className="text-[11px] text-zinc-400">
                      Already linked to this job: Materials {formatCurrency(existingLinkedMat)} • Other{' '}
                      {formatCurrency(existingLinkedOther)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => addExpenseLine()}
                  className="inline-flex items-center gap-1 rounded-lg border border-yellow-400/40 bg-yellow-400/10 px-3 py-1.5 text-xs font-bold text-yellow-400 hover:bg-yellow-400/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Expense
                </button>
              </div>
            </div>

            {expenseLines.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">
                No new expense rows added. Click &ldquo;Add Expense&rdquo; if you spent on materials, petrol, or helper charges for this job.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {expenseLines.map((line) => (
                  <div
                    key={line.id}
                    className="grid gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-3">
                      <select
                        value={line.category}
                        onChange={(e) => updateExpenseLine(line.id, { category: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                      >
                        {categoryOptions.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={line.description}
                        onChange={(e) =>
                          updateExpenseLine(line.id, { description: e.target.value })
                        }
                        placeholder="Expense description..."
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white focus:border-yellow-400 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={line.amount}
                        onChange={(e) => updateExpenseLine(line.id, { amount: e.target.value })}
                        placeholder="Amount"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-rose-400 focus:border-yellow-400 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={line.paymentMethod}
                        onChange={(e) =>
                          updateExpenseLine(line.id, {
                            paymentMethod: e.target.value as PaymentMethod,
                          })
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-white"
                      >
                        <option value="cash">Cash</option>
                        <option value="upi">UPI</option>
                        <option value="bank_transfer">Bank</option>
                      </select>
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => removeExpenseLine(line.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                        title="Remove line"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* LIVE PROFIT CALCULATION PREVIEW */}
          <div className="grid gap-3 rounded-xl border border-yellow-400/35 bg-black p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] uppercase text-zinc-400">Total Income After Save</p>
              <p className="text-base font-bold text-emerald-400">
                {formatCurrency(liveMetrics.totalIncomeAfter)}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-zinc-400">Total Job Cost After Save</p>
              <p className="text-base font-bold text-rose-400">
                {formatCurrency(liveMetrics.totalCostAfter)}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5 text-yellow-400" />
                <p className="text-[11px] font-bold uppercase text-yellow-400">
                  Net Cash Profit on Work
                </p>
              </div>
              <p
                className={`text-lg font-extrabold ${
                  liveMetrics.cashProfitAfter >= 0 ? 'text-yellow-400' : 'text-rose-400'
                }`}
              >
                {formatCurrency(liveMetrics.cashProfitAfter)}
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-yellow-300 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting ? 'Saving...' : 'Complete & Save Income/Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
