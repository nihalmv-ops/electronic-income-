import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  MapPin,
  Receipt,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { expenseService } from '../../services/expenseService';
import { workService } from '../../services/workService';
import type { CustomerListItem } from '../../types/customer.types';
import type { ExpenseCategoryItem } from '../../types/expense.types';
import type { PaymentMethod } from '../../types/income.types';
import type { WorkRecord } from '../../types/work.types';
import { formatCurrency } from '../../utils/formatters';

interface QuickWorkModalProps {
  isOpen: boolean;
  customers: CustomerListItem[];
  onClose: () => void;
  onSaved: (
    work: WorkRecord,
    message: string,
    createdIncomeId?: string
  ) => void;
}

const DEFAULT_CATS = [
  { slug: 'electrical_materials', name: 'Electrical materials' },
  { slug: 'petrol_and_transportation', name: 'Petrol and transportation' },
  { slug: 'tools_and_equipment', name: 'Tools and equipment' },
  { slug: 'maintenance', name: 'Maintenance' },
  { slug: 'other_expenses', name: 'Other expenses' },
];

export function QuickWorkModal({
  isOpen,
  customers,
  onClose,
  onSaved,
}: QuickWorkModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [clientMode, setClientMode] = useState<'existing' | 'new'>(
    customers.length > 0 ? 'existing' : 'new'
  );
  const [customerId, setCustomerId] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');

  const [title, setTitle] = useState('');
  const [workDate, setWorkDate] = useState(todayIso);
  const [place, setPlace] = useState('');

  const [receivedAmount, setReceivedAmount] = useState('');
  const [totalBillAmount, setTotalBillAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');

  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('electrical_materials');
  const [expenseDescription, setExpenseDescription] = useState('');
  const [expensePaymentMethod, setExpensePaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');

  const [categories, setCategories] = useState<ExpenseCategoryItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setClientMode(customers.length > 0 ? 'existing' : 'new');
    const firstCust = customers[0];
    setCustomerId(firstCust?._id ?? '');
    setNewClientName('');
    setNewClientPhone('');
    setTitle('');
    setWorkDate(todayIso);
    setPlace(firstCust?.location || firstCust?.address || '');
    setReceivedAmount('');
    setTotalBillAmount('');
    setPaymentMethod('cash');
    setExpenseAmount('');
    setExpenseCategory('electrical_materials');
    setExpenseDescription('');
    setExpensePaymentMethod('cash');
    setNotes('');
    setErrorMessage(null);

    expenseService
      .listCategories(false)
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [isOpen, customers, todayIso]);

  const categoryOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c) => ({ slug: c.slug, name: c.name }));
    }
    return DEFAULT_CATS;
  }, [categories]);

  const liveProfit = useMemo(() => {
    const rec = Math.max(0, Number(receivedAmount || 0) || 0);
    const exp = Math.max(0, Number(expenseAmount || 0) || 0);
    const hasCustomBill = totalBillAmount.trim() !== '';
    const bill = hasCustomBill ? Math.max(0, Number(totalBillAmount || 0) || 0) : rec;
    const cashProfit = rec - exp;
    const billedProfit = bill - exp;
    const pending = Math.max(0, bill - rec);
    const margin = bill > 0 ? Math.round((billedProfit / bill) * 1000) / 10 : 0;
    return { rec, exp, bill, cashProfit, billedProfit, pending, margin };
  }, [receivedAmount, expenseAmount, totalBillAmount]);

  if (!isOpen) return null;

  function handleSelectExistingCustomer(nextId: string) {
    setCustomerId(nextId);
    const found = customers.find((c) => c._id === nextId);
    if (found) {
      setPlace(found.location || found.address || '');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (clientMode === 'existing' && !customerId) {
      setErrorMessage('Please select a client or switch to New Client.');
      return;
    }
    if (clientMode === 'new') {
      if (newClientName.trim().length < 2) {
        setErrorMessage('Enter client name (at least 2 characters).');
        return;
      }
      if (!/^[0-9+\-\s()]{7,20}$/.test(newClientPhone.trim())) {
        setErrorMessage('Enter a valid client phone number.');
        return;
      }
    }
    if (title.trim().length < 2) {
      setErrorMessage('Enter the repair work details (min 2 characters).');
      return;
    }
    if (place.trim().length < 2) {
      setErrorMessage('Enter the job place / location.');
      return;
    }

    const recAmt = Number(receivedAmount || 0);
    const expAmt = Number(expenseAmount || 0);
    const billAmt = totalBillAmount.trim() !== '' ? Number(totalBillAmount || 0) : recAmt;

    if (!Number.isFinite(recAmt) || recAmt < 0) {
      setErrorMessage('Received money must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(billAmt) || billAmt < 0) {
      setErrorMessage('Customer total amount must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(expAmt) || expAmt < 0) {
      setErrorMessage('Expense amount must be 0 or greater.');
      return;
    }
    if (billAmt < recAmt) {
      setErrorMessage('Customer total amount cannot be less than money received.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await workService.quickComplete({
        ...(clientMode === 'existing'
          ? { customerId }
          : { newCustomer: { name: newClientName.trim(), phone: newClientPhone.trim() } }),
        title: title.trim(),
        place: place.trim(),
        workDate: workDate ? `${workDate}T12:00:00.000Z` : undefined,
        receivedAmount: recAmt,
        totalBillAmount: billAmt,
        paymentMethod,
        expenseAmount: expAmt,
        expenseCategory,
        expenseDescription: expenseDescription.trim() || undefined,
        expensePaymentMethod,
        notes: notes.trim() || undefined,
      });

      onSaved(
        result.work,
        `Saved ${result.work.workNumber} (${result.customer.name}) • Income: ${formatCurrency(
          recAmt
        )} • Expense: ${formatCurrency(expAmt)} • Net Profit: ${formatCurrency(recAmt - expAmt)}`,
        result.income?._id
      );
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Could not save quick job entry.'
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
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                Quick Client Work (Income, Expense &amp; Profit)
              </h2>
              <p className="text-xs text-zinc-400">
                Enter client, work, date, place, received money &amp; expenses in one simple step.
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

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 1. CLIENT */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                1. Client Details
              </span>
              <div className="flex gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setClientMode('existing')}
                  disabled={customers.length === 0}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                    clientMode === 'existing'
                      ? 'bg-yellow-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  } disabled:opacity-40`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Existing Client
                </button>
                <button
                  type="button"
                  onClick={() => setClientMode('new')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                    clientMode === 'new'
                      ? 'bg-yellow-400 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  New Client
                </button>
              </div>
            </div>

            {clientMode === 'existing' ? (
              <select
                value={customerId}
                onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-white focus:border-yellow-400 focus:outline-none"
              >
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.customerId} — {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Client Name *"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* 2. WORK, DATE, PLACE */}
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">
                Work Done *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Fan & switchboard repair"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase text-zinc-400">
                <Calendar className="h-3.5 w-3.5 text-yellow-400" />
                Date *
              </label>
              <input
                type="date"
                required
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase text-zinc-400">
                <MapPin className="h-3.5 w-3.5 text-yellow-400" />
                Place / Location *
              </label>
              <input
                type="text"
                required
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="e.g. Kaloor, Kochi"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>
          </div>

          {/* 3. MONEY RECEIVED (INCOME) & EXPENSES */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Income Box */}
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-zinc-950/70 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-400">
                  <Wallet className="h-4 w-4" />
                  Client Amount &amp; Income
                </span>
                {liveProfit.bill > 0 && liveProfit.pending > 0 && (
                  <button
                    type="button"
                    onClick={() => setReceivedAmount(String(liveProfit.bill))}
                    className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    Mark Full Paid
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                    Customer Total Amount (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={totalBillAmount}
                    onChange={(e) => setTotalBillAmount(e.target.value)}
                    placeholder={receivedAmount || '0'}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-bold text-white focus:border-yellow-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                    Received Money (INR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={receivedAmount}
                    onChange={(e) => setReceivedAmount(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-bold text-emerald-400 focus:border-yellow-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs">
                <span className="font-semibold text-zinc-400">Pending Amount</span>
                <span
                  className={`font-bold ${
                    liveProfit.pending > 0 ? 'text-yellow-400' : 'text-emerald-400'
                  }`}
                >
                  {formatCurrency(liveProfit.pending)}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-yellow-400 focus:outline-none"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
            </div>

            {/* Expense Box */}
            <div className="space-y-3 rounded-xl border border-rose-500/30 bg-zinc-950/70 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-rose-400">
                  <Receipt className="h-4 w-4" />
                  Expenses (Materials / Petrol)
                </span>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                  Expense Amount (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-base font-bold text-rose-400 focus:border-yellow-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                    Category
                  </label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-white focus:border-yellow-400 focus:outline-none"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                    Paid Via
                  </label>
                  <select
                    value={expensePaymentMethod}
                    onChange={(e) => setExpensePaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-white focus:border-yellow-400 focus:outline-none"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank</option>
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={expenseDescription}
                onChange={(e) => setExpenseDescription(e.target.value)}
                placeholder="Expense note (e.g. Wire + MCB + petrol)"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-yellow-400 focus:outline-none"
              />
            </div>
          </div>

          {/* LIVE TOTAL PROFIT SUMMARY */}
          <div className="rounded-xl border border-yellow-400/40 bg-black p-4">
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4 sm:text-left">
              <div>
                <p className="text-[11px] uppercase text-zinc-400">Customer Total</p>
                <p className="mt-0.5 text-base font-bold text-white">
                  {formatCurrency(liveProfit.bill)}
                </p>
                <p className="text-[10px] text-amber-300">
                  Pending: {formatCurrency(liveProfit.pending)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-zinc-400">Income Received</p>
                <p className="mt-0.5 text-base font-bold text-emerald-400">
                  {formatCurrency(liveProfit.rec)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-zinc-400">Total Expense</p>
                <p className="mt-0.5 text-base font-bold text-rose-400">
                  {formatCurrency(liveProfit.exp)}
                </p>
              </div>
              <div>
                <div className="flex items-center justify-center gap-1 sm:justify-start">
                  <TrendingUp className="h-3.5 w-3.5 text-yellow-400" />
                  <p className="text-[11px] font-bold uppercase text-yellow-400">
                    Total Profit ({liveProfit.margin}%)
                  </p>
                </div>
                <p
                  className={`mt-0.5 text-lg font-extrabold ${
                    liveProfit.cashProfit >= 0 ? 'text-yellow-400' : 'text-rose-400'
                  }`}
                >
                  {formatCurrency(liveProfit.cashProfit)}
                </p>
                {liveProfit.pending > 0 && (
                  <p className="text-[10px] text-zinc-400">
                    After Pending: {formatCurrency(liveProfit.billedProfit)}
                  </p>
                )}
              </div>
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
              {isSubmitting ? 'Saving...' : 'Save Job, Income & Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
