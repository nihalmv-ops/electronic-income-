import mongoose, { Types } from 'mongoose';
import { runWithOptionalTransaction } from '../config/database';
import { env } from '../config/env';
import { Customer, Income, Work, type PaymentMethod } from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import type {
  CorrectPaymentInput,
  CreatePaymentInput,
  IncomeReportQuery,
  ListIncomeQuery,
  RefundPaymentInput,
} from '../validations/income.validation';
import type { PrintableReceiptData } from './pdfReceipt.service';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getLocalUtcOffsetString(referenceDate: Date): string {
  const offsetMinutes = referenceDate.getTimezoneOffset();
  const sign = offsetMinutes <= 0 ? '+' : '-';
  const absMinutes = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absMinutes / 60)).padStart(2, '0');
  const minutes = String(absMinutes % 60).padStart(2, '0');
  return `${sign}${hours}:${minutes}`;
}

function parseDateBoundary(value: string, endOfDay = false): Date {
  const isoDateOnly = /^\d{4}-\d{2}-\d{2}$/.exec(value);
  if (isoDateOnly) {
    const [year, month, day] = value.split('-').map(Number);
    return endOfDay
      ? new Date(year, month - 1, day + 1, 0, 0, 0, 0)
      : new Date(year, month - 1, day, 0, 0, 0, 0);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid date value: ${value}`, 400);
  }
  return parsed;
}

function getStartOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

async function sumSignedIncome(match: Record<string, unknown>): Promise<number> {
  const agg = await Income.aggregate<{ total: number }>([
    { $match: match },
    { $group: { _id: null, total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } } } },
  ]);
  return roundCurrency(agg[0]?.total ?? 0);
}

export async function getIncomeSummary(requestedYear?: number) {
  const now = new Date();
  const selectedYear = requestedYear ?? now.getFullYear();

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);

  const weekStart = getStartOfWeekMonday(now);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);

  const yearStart = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
  const yearEnd = new Date(selectedYear + 1, 0, 1, 0, 0, 0, 0);

  const [
    todayIncome,
    weeklyIncome,
    monthlyIncome,
    yearlyIncome,
    totalReceivedPayments,
    paymentCount,
    pendingWorksAgg,
    methodAgg,
  ] = await Promise.all([
    sumSignedIncome({ paymentDate: { $gte: todayStart, $lt: todayEnd } }),
    sumSignedIncome({ paymentDate: { $gte: weekStart, $lt: weekEnd } }),
    sumSignedIncome({ paymentDate: { $gte: monthStart, $lt: monthEnd } }),
    sumSignedIncome({ paymentDate: { $gte: yearStart, $lt: yearEnd } }),
    sumSignedIncome({}),
    Income.countDocuments({ entryType: 'payment' }),
    Work.aggregate<{ totalPending: number; count: number }>([
      {
        $match: {
          status: { $ne: 'cancelled' },
          $expr: { $gt: ['$totalAmount', '$paidAmount'] },
        },
      },
      {
        $group: {
          _id: null,
          totalPending: { $sum: { $subtract: ['$totalAmount', '$paidAmount'] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Income.aggregate<{ _id: string; total: number }>([
      {
        $group: {
          _id: '$paymentMethod',
          total: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
        },
      },
    ]),
  ]);

  const methodTotals = new Map(methodAgg.map((m) => [m._id, roundCurrency(m.total)]));

  return {
    selectedYear,
    todayIncome,
    weeklyIncome,
    monthlyIncome,
    yearlyIncome,
    totalReceivedPayments,
    paymentCount,
    pendingCustomerPayments: roundCurrency(pendingWorksAgg[0]?.totalPending ?? 0),
    pendingCustomerWorksCount: pendingWorksAgg[0]?.count ?? 0,
    cashIncome: methodTotals.get('cash') ?? 0,
    upiIncome: methodTotals.get('upi') ?? 0,
    bankTransferIncome: methodTotals.get('bank_transfer') ?? 0,
  };
}

export async function createPayment(
  input: CreatePaymentInput,
  adminId: string,
  headerIdempotencyKey?: string
) {
  const effectiveIdempotencyKey = input.idempotencyKey || headerIdempotencyKey?.trim() || undefined;

  if (effectiveIdempotencyKey) {
    const duplicate = await Income.findOne({ idempotencyKey: effectiveIdempotencyKey }).lean();
    if (duplicate) {
      throw new AppError(
        `Duplicate payment blocked: already recorded as ${duplicate.receiptNumber} (${duplicate.paymentId})`,
        409,
        {
          existingPaymentId: duplicate._id.toString(),
          receiptNumber: duplicate.receiptNumber,
          paymentId: duplicate.paymentId,
        }
      );
    }
  }

  const createdIncomeId = await runWithOptionalTransaction(async (session) => {
    const customerQuery = Customer.findById(input.customerId);
    if (session) customerQuery.session(session);
    const customer = await customerQuery.lean();
    if (!customer) {
      throw new AppError('Selected customer not found', 404);
    }
    if (customer.isArchived) {
      throw new AppError('Cannot record a payment for an archived customer', 400);
    }

    let workDoc = null;
    let totalBillSnapshot = 0;
    let previousPaymentsSnapshot = 0;
    let remainingBalanceSnapshot = 0;

    if (input.workId) {
      const workQuery = Work.findById(input.workId);
      if (session) workQuery.session(session);
      workDoc = await workQuery;

      if (!workDoc) {
        throw new AppError('Selected repair work not found', 404);
      }
      if (workDoc.customerId.toString() !== input.customerId) {
        throw new AppError('Selected repair work does not belong to the chosen customer', 400);
      }
      if (workDoc.status === 'cancelled') {
        throw new AppError('Cannot record payment against a cancelled repair work', 400);
      }

      const outstandingBalance = roundCurrency(
        Math.max(0, workDoc.totalAmount - workDoc.paidAmount)
      );

      if (input.amount > outstandingBalance) {
        if (!input.allowOverpayment) {
          throw new AppError(
            `Payment amount (${input.amount}) exceeds outstanding balance (${outstandingBalance}). Authorize overpayment explicitly to continue.`,
            400
          );
        }
        if (!input.overpaymentReason?.trim()) {
          throw new AppError(
            'An authorization reason is required when recording an overpayment.',
            400
          );
        }
      }

      totalBillSnapshot = workDoc.totalAmount;
      previousPaymentsSnapshot = workDoc.paidAmount;
      remainingBalanceSnapshot = roundCurrency(
        Math.max(0, workDoc.totalAmount - roundCurrency(workDoc.paidAmount + input.amount))
      );
    }

    const now = new Date();
    const incomeDocs = await Income.create(
      [
        {
          customerId: new Types.ObjectId(input.customerId),
          workId: input.workId ? new Types.ObjectId(input.workId) : undefined,
          entryType: 'payment',
          status: 'completed',
          amount: input.amount,
          signedAmount: input.amount,
          refundedAmount: 0,
          paymentDate: input.paymentDate ?? now,
          paymentMethod: input.paymentMethod,
          category: input.category,
          transactionReference: input.transactionReference,
          idempotencyKey: effectiveIdempotencyKey,
          isOverpaymentAuthorized: input.allowOverpayment,
          overpaymentReason: input.overpaymentReason,
          workTotalBillSnapshot: totalBillSnapshot,
          previousPaymentsSnapshot,
          remainingBalanceSnapshot,
          notes: input.notes,
          recordedBy: new Types.ObjectId(adminId),
          auditHistory: [
            {
              action: 'created',
              newAmount: input.amount,
              newMethod: input.paymentMethod,
              reason: input.allowOverpayment
                ? `Overpayment authorized: ${input.overpaymentReason}`
                : 'Initial payment recorded',
              performedBy: new Types.ObjectId(adminId),
              performedAt: now,
            },
          ],
        },
      ],
      session ? { session } : undefined
    );
    const createdIncome = incomeDocs[0];

    if (workDoc) {
      try {
        workDoc.paidAmount = roundCurrency(workDoc.paidAmount + input.amount);
        if (input.allowOverpayment) {
          workDoc.allowOverpayment = true;
        }
        await workDoc.save(session ? { session } : undefined);
      } catch (err) {
        if (!session) {
          // Compensate on standalone MongoDB without multi-doc transactions
          await Income.deleteOne({ _id: createdIncome._id });
        }
        throw err;
      }
    }

    return createdIncome._id.toString();
  });

  return getIncomeById(createdIncomeId);
}

export async function listIncome(query: ListIncomeQuery) {
  const filter: Record<string, unknown> = {};

  if (query.customerId) {
    filter.customerId = new mongoose.Types.ObjectId(query.customerId);
  }
  if (query.workId) {
    filter.workId = new mongoose.Types.ObjectId(query.workId);
  }
  if (query.paymentMethod !== 'all') {
    filter.paymentMethod = query.paymentMethod;
  }
  if (query.entryType !== 'all') {
    filter.entryType = query.entryType;
  }
  if (query.status !== 'all') {
    filter.status = query.status;
  }

  if (query.dateFrom || query.dateTo) {
    const range: Record<string, Date> = {};
    if (query.dateFrom) {
      range.$gte = parseDateBoundary(query.dateFrom, false);
    }
    if (query.dateTo) {
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo);
      range[isDateOnly ? '$lt' : '$lte'] = parseDateBoundary(query.dateTo, isDateOnly);
    }
    filter.paymentDate = range;
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const matchedCustomers = await Customer.find({
      $or: [
        { name: { $regex: escaped, $options: 'i' } },
        { customerId: { $regex: escaped, $options: 'i' } },
        { phone: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();

    const matchedWorks = await Work.find({
      $or: [
        { workNumber: { $regex: escaped, $options: 'i' } },
        { title: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();

    const orFilters: Record<string, unknown>[] = [
      { paymentId: { $regex: escaped, $options: 'i' } },
      { receiptNumber: { $regex: escaped, $options: 'i' } },
      { transactionReference: { $regex: escaped, $options: 'i' } },
      { notes: { $regex: escaped, $options: 'i' } },
    ];

    if (matchedCustomers.length > 0) {
      orFilters.push({ customerId: { $in: matchedCustomers.map((c) => c._id) } });
    }
    if (matchedWorks.length > 0) {
      orFilters.push({ workId: { $in: matchedWorks.map((w) => w._id) } });
    }
    filter.$or = orFilters;
  }

  const skip = (query.page - 1) * query.limit;

  const [items, totalItems] = await Promise.all([
    Income.find(filter)
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('customerId', 'customerId name phone location address')
      .populate('workId', 'workNumber title totalAmount paidAmount paymentStatus')
      .lean(),
    Income.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / query.limit));

  return {
    items: items.map((item) => ({
      ...item,
      _id: item._id.toString(),
      signedAmount: item.signedAmount ?? item.amount,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      totalItems,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPrevPage: query.page > 1,
    },
  };
}

export async function getIncomeById(id: string) {
  const payment = await Income.findById(id)
    .populate('customerId', 'customerId name phone alternatePhone address location')
    .populate('workId', 'workNumber title locationAddress totalAmount paidAmount paymentStatus status')
    .populate('parentPaymentId', 'paymentId receiptNumber amount paymentDate')
    .populate('recordedBy', 'name email')
    .populate('auditHistory.performedBy', 'name email')
    .lean();

  if (!payment) {
    throw new AppError('Payment record not found', 404);
  }

  const refunds = await Income.find({ parentPaymentId: payment._id })
    .sort({ createdAt: -1 })
    .select('paymentId receiptNumber amount paymentDate paymentMethod notes createdAt')
    .lean();

  return {
    payment: {
      ...payment,
      _id: payment._id.toString(),
      signedAmount: payment.signedAmount ?? payment.amount,
    },
    refunds: refunds.map((r) => ({
      ...r,
      _id: r._id.toString(),
    })),
  };
}

export async function correctPayment(id: string, input: CorrectPaymentInput, adminId: string) {
  await runWithOptionalTransaction(async (session) => {
    const query = Income.findById(id);
    if (session) query.session(session);
    const payment = await query;

    if (!payment) {
      throw new AppError('Payment record not found', 404);
    }
    if (payment.entryType === 'refund') {
      throw new AppError('Refund entries cannot be edited directly', 400);
    }

    const previousAmount = payment.amount;
    const previousMethod = payment.paymentMethod;
    const nextAmount = input.amount !== undefined ? roundCurrency(input.amount) : previousAmount;
    const delta = roundCurrency(nextAmount - previousAmount);

    if (nextAmount < (payment.refundedAmount ?? 0)) {
      throw new AppError(
        `Corrected amount (${nextAmount}) cannot be less than already refunded amount (${payment.refundedAmount})`,
        400
      );
    }

    if (delta !== 0 && payment.workId) {
      const workQuery = Work.findById(payment.workId);
      if (session) workQuery.session(session);
      const workDoc = await workQuery;

      if (workDoc) {
        const nextWorkPaid = roundCurrency(workDoc.paidAmount + delta);
        if (nextWorkPaid < 0) {
          throw new AppError('Correction would result in negative paid amount on the work', 400);
        }
        if (nextWorkPaid > workDoc.totalAmount && !input.allowOverpayment && !workDoc.allowOverpayment) {
          throw new AppError(
            `Corrected payment causes total paid (${nextWorkPaid}) to exceed repair bill (${workDoc.totalAmount}). Authorize overpayment to proceed.`,
            400
          );
        }
        if (input.allowOverpayment) {
          workDoc.allowOverpayment = true;
        }
        workDoc.paidAmount = nextWorkPaid;
        await workDoc.save(session ? { session } : undefined);

        payment.remainingBalanceSnapshot = roundCurrency(
          Math.max(0, workDoc.totalAmount - nextWorkPaid)
        );
      }
    }

    payment.amount = nextAmount;
    payment.signedAmount = nextAmount;
    if (input.paymentMethod) payment.paymentMethod = input.paymentMethod;
    if (input.paymentDate) payment.paymentDate = input.paymentDate;
    if ('transactionReference' in input) payment.transactionReference = input.transactionReference;
    if ('notes' in input) payment.notes = input.notes;
    if (input.allowOverpayment) payment.isOverpaymentAuthorized = true;

    const refunded = payment.refundedAmount ?? 0;
    payment.status =
      refunded >= nextAmount
        ? 'refunded'
        : refunded > 0
          ? 'partially_refunded'
          : 'completed';

    payment.auditHistory.push({
      action: 'corrected',
      previousAmount,
      newAmount: nextAmount,
      previousMethod,
      newMethod: payment.paymentMethod as PaymentMethod,
      reason: input.reason,
      performedBy: new Types.ObjectId(adminId),
      performedAt: new Date(),
    });

    await payment.save(session ? { session } : undefined);
  });

  return getIncomeById(id);
}

export async function refundPayment(id: string, input: RefundPaymentInput, adminId: string) {
  const refundId = await runWithOptionalTransaction(async (session) => {
    const query = Income.findById(id);
    if (session) query.session(session);
    const original = await query;

    if (!original) {
      throw new AppError('Original payment record not found', 404);
    }
    if (original.entryType === 'refund') {
      throw new AppError('Cannot refund a refund record', 400);
    }

    const remainingRefundable = roundCurrency(original.amount - (original.refundedAmount ?? 0));
    if (remainingRefundable <= 0) {
      throw new AppError('This payment has already been fully refunded', 400);
    }
    if (input.amount > remainingRefundable) {
      throw new AppError(
        `Refund amount (${input.amount}) exceeds remaining refundable amount (${remainingRefundable})`,
        400
      );
    }

    let workDoc = null;
    let totalBillSnapshot = original.workTotalBillSnapshot ?? 0;
    let previousPaidSnapshot = 0;
    let remainingBalanceSnapshot = 0;

    if (original.workId) {
      const workQuery = Work.findById(original.workId);
      if (session) workQuery.session(session);
      workDoc = await workQuery;
      if (workDoc) {
        totalBillSnapshot = workDoc.totalAmount;
        previousPaidSnapshot = workDoc.paidAmount;
        const nextPaid = roundCurrency(Math.max(0, workDoc.paidAmount - input.amount));
        remainingBalanceSnapshot = roundCurrency(Math.max(0, workDoc.totalAmount - nextPaid));
      }
    }

    const now = new Date();
    const refundDocs = await Income.create(
      [
        {
          customerId: original.customerId,
          workId: original.workId,
          entryType: 'refund',
          status: 'completed',
          amount: input.amount,
          signedAmount: -input.amount,
          refundedAmount: 0,
          parentPaymentId: original._id,
          paymentDate: input.refundDate ?? now,
          paymentMethod: input.paymentMethod ?? original.paymentMethod,
          category: original.category,
          transactionReference: input.transactionReference,
          workTotalBillSnapshot: totalBillSnapshot,
          previousPaymentsSnapshot: previousPaidSnapshot,
          remainingBalanceSnapshot,
          notes: `Refund for ${original.receiptNumber}: ${input.reason}`,
          recordedBy: new Types.ObjectId(adminId),
          auditHistory: [
            {
              action: 'refunded',
              newAmount: input.amount,
              newMethod: input.paymentMethod ?? original.paymentMethod,
              reason: input.reason,
              performedBy: new Types.ObjectId(adminId),
              performedAt: now,
            },
          ],
        },
      ],
      session ? { session } : undefined
    );
    const refundDoc = refundDocs[0];

    original.refundedAmount = roundCurrency((original.refundedAmount ?? 0) + input.amount);
    original.status =
      original.refundedAmount >= original.amount ? 'refunded' : 'partially_refunded';
    original.auditHistory.push({
      action: 'refunded',
      previousAmount: original.amount,
      newAmount: roundCurrency(original.amount - original.refundedAmount),
      reason: `Refund ${refundDoc.receiptNumber} (${input.amount}): ${input.reason}`,
      performedBy: new Types.ObjectId(adminId),
      performedAt: now,
    });
    await original.save(session ? { session } : undefined);

    if (workDoc) {
      workDoc.paidAmount = roundCurrency(Math.max(0, workDoc.paidAmount - input.amount));
      await workDoc.save(session ? { session } : undefined);
    }

    return refundDoc._id.toString();
  });

  return {
    refund: (await getIncomeById(refundId)).payment,
    originalPayment: (await getIncomeById(id)).payment,
  };
}

export async function getWorkPaymentsSummary(workId: string) {
  const work = await Work.findById(workId)
    .populate('customerId', 'customerId name phone location')
    .lean();

  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  const payments = await Income.find({ workId: work._id })
    .sort({ paymentDate: -1, createdAt: -1 })
    .lean();

  return {
    work: {
      ...work,
      _id: work._id.toString(),
      balanceAmount: roundCurrency(Math.max(0, work.totalAmount - work.paidAmount)),
    },
    items: payments.map((p) => ({
      ...p,
      _id: p._id.toString(),
      signedAmount: p.signedAmount ?? p.amount,
    })),
  };
}

export async function getIncomeReceiptData(id: string): Promise<PrintableReceiptData> {
  const payment = await Income.findById(id)
    .populate<{
      customerId: {
        customerId: string;
        name: string;
        phone: string;
        address: string;
        location?: string;
      } | null;
    }>('customerId', 'customerId name phone address location')
    .populate<{
      workId: {
        _id: Types.ObjectId;
        workNumber: string;
        title: string;
        locationAddress: string;
        status: string;
        totalAmount: number;
        paidAmount: number;
        paymentStatus: string;
      } | null;
    }>('workId', 'workNumber title locationAddress status totalAmount paidAmount paymentStatus')
    .lean();

  if (!payment) {
    throw new AppError('Payment record not found', 404);
  }

  const work = payment.workId;
  const totalBill = payment.workTotalBillSnapshot ?? work?.totalAmount ?? payment.amount;
  const previousPayments =
    payment.previousPaymentsSnapshot ??
    (work ? roundCurrency(Math.max(0, work.paidAmount - (payment.signedAmount ?? payment.amount))) : 0);
  const remainingBalance =
    payment.remainingBalanceSnapshot ??
    (work ? roundCurrency(Math.max(0, work.totalAmount - work.paidAmount)) : 0);

  return {
    business: {
      name: env.BUSINESS_NAME,
      phone: env.BUSINESS_PHONE,
      address: env.BUSINESS_ADDRESS,
    },
    payment: {
      _id: payment._id.toString(),
      paymentId: payment.paymentId ?? payment.receiptNumber,
      receiptNumber: payment.receiptNumber,
      entryType: payment.entryType ?? 'payment',
      status: payment.status ?? 'completed',
      amount: payment.amount,
      signedAmount: payment.signedAmount ?? payment.amount,
      refundedAmount: payment.refundedAmount ?? 0,
      paymentMethod: payment.paymentMethod,
      category: payment.category,
      paymentDate: payment.paymentDate,
      transactionReference: payment.transactionReference,
      notes: payment.notes,
    },
    customer: payment.customerId
      ? {
          customerId: payment.customerId.customerId,
          name: payment.customerId.name,
          phone: payment.customerId.phone,
          address: payment.customerId.address,
          location: payment.customerId.location,
        }
      : null,
    work: work
      ? {
          workNumber: work.workNumber,
          title: work.title,
          locationAddress: work.locationAddress,
          status: work.status,
          paymentStatus: work.paymentStatus,
        }
      : null,
    financials: {
      totalBill: roundCurrency(totalBill),
      previousPayments: roundCurrency(previousPayments),
      currentPayment: roundCurrency(payment.amount),
      remainingBalance: roundCurrency(remainingBalance),
    },
  };
}

export async function getIncomeReport(query: IncomeReportQuery) {
  const now = new Date();
  const selectedYear = query.year ?? now.getFullYear();
  const tzOffset = getLocalUtcOffsetString(now);

  const match: Record<string, unknown> = {};
  if (query.paymentMethod !== 'all') {
    match.paymentMethod = query.paymentMethod;
  }

  let rangeStart: Date;
  let rangeEnd: Date;

  if (query.type === 'daily') {
    rangeEnd = query.dateTo
      ? parseDateBoundary(query.dateTo, /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo))
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    rangeStart = query.dateFrom
      ? parseDateBoundary(query.dateFrom, false)
      : new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate() - 30, 0, 0, 0, 0);
  } else if (query.type === 'weekly') {
    rangeEnd = query.dateTo
      ? parseDateBoundary(query.dateTo, /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo))
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    rangeStart = query.dateFrom
      ? parseDateBoundary(query.dateFrom, false)
      : new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate() - 84, 0, 0, 0, 0);
  } else if (query.type === 'monthly') {
    rangeStart = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
    rangeEnd = new Date(selectedYear + 1, 0, 1, 0, 0, 0, 0);
  } else if (query.type === 'yearly') {
    rangeStart = new Date(selectedYear - 4, 0, 1, 0, 0, 0, 0);
    rangeEnd = new Date(selectedYear + 1, 0, 1, 0, 0, 0, 0);
  } else {
    // custom or payment_method
    rangeStart = query.dateFrom
      ? parseDateBoundary(query.dateFrom, false)
      : new Date(selectedYear, 0, 1, 0, 0, 0, 0);
    rangeEnd = query.dateTo
      ? parseDateBoundary(query.dateTo, /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo))
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  }

  match.paymentDate = { $gte: rangeStart, $lt: rangeEnd };

  const groupIdExpr =
    query.type === 'payment_method'
      ? '$paymentMethod'
      : query.type === 'yearly'
        ? { $year: { date: '$paymentDate', timezone: tzOffset } }
        : query.type === 'monthly'
          ? { $month: { date: '$paymentDate', timezone: tzOffset } }
          : query.type === 'weekly'
            ? { $dateToString: { format: '%G-W%V', date: '$paymentDate', timezone: tzOffset } }
            : { $dateToString: { format: '%Y-%m-%d', date: '$paymentDate', timezone: tzOffset } };

  const [groupedRows, totalsAgg] = await Promise.all([
    Income.aggregate<{
      _id: string | number;
      count: number;
      grossReceived: number;
      refunds: number;
      netIncome: number;
      cash: number;
      upi: number;
      bankTransfer: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: groupIdExpr,
          count: { $sum: 1 },
          grossReceived: {
            $sum: { $cond: [{ $ne: ['$entryType', 'refund'] }, '$amount', 0] },
          },
          refunds: {
            $sum: { $cond: [{ $eq: ['$entryType', 'refund'] }, '$amount', 0] },
          },
          netIncome: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
          cash: {
            $sum: {
              $cond: [
                { $eq: ['$paymentMethod', 'cash'] },
                { $ifNull: ['$signedAmount', '$amount'] },
                0,
              ],
            },
          },
          upi: {
            $sum: {
              $cond: [
                { $eq: ['$paymentMethod', 'upi'] },
                { $ifNull: ['$signedAmount', '$amount'] },
                0,
              ],
            },
          },
          bankTransfer: {
            $sum: {
              $cond: [
                { $eq: ['$paymentMethod', 'bank_transfer'] },
                { $ifNull: ['$signedAmount', '$amount'] },
                0,
              ],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Income.aggregate<{
      totalTransactions: number;
      grossReceived: number;
      totalRefunds: number;
      netIncome: number;
      cashTotal: number;
      upiTotal: number;
      bankTransferTotal: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: null,
          totalTransactions: { $sum: 1 },
          grossReceived: {
            $sum: { $cond: [{ $ne: ['$entryType', 'refund'] }, '$amount', 0] },
          },
          totalRefunds: {
            $sum: { $cond: [{ $eq: ['$entryType', 'refund'] }, '$amount', 0] },
          },
          netIncome: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
          cashTotal: {
            $sum: {
              $cond: [
                { $eq: ['$paymentMethod', 'cash'] },
                { $ifNull: ['$signedAmount', '$amount'] },
                0,
              ],
            },
          },
          upiTotal: {
            $sum: {
              $cond: [
                { $eq: ['$paymentMethod', 'upi'] },
                { $ifNull: ['$signedAmount', '$amount'] },
                0,
              ],
            },
          },
          bankTransferTotal: {
            $sum: {
              $cond: [
                { $eq: ['$paymentMethod', 'bank_transfer'] },
                { $ifNull: ['$signedAmount', '$amount'] },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  let rows;
  if (query.type === 'monthly') {
    const map = new Map(groupedRows.map((r) => [Number(r._id), r]));
    rows = MONTH_LABELS.map((label, idx) => {
      const m = idx + 1;
      const entry = map.get(m);
      return {
        period: `${selectedYear}-${String(m).padStart(2, '0')}`,
        label,
        count: entry?.count ?? 0,
        grossReceived: roundCurrency(entry?.grossReceived ?? 0),
        refunds: roundCurrency(entry?.refunds ?? 0),
        netIncome: roundCurrency(entry?.netIncome ?? 0),
        cash: roundCurrency(entry?.cash ?? 0),
        upi: roundCurrency(entry?.upi ?? 0),
        bankTransfer: roundCurrency(entry?.bankTransfer ?? 0),
      };
    });
  } else if (query.type === 'yearly') {
    const map = new Map(groupedRows.map((r) => [Number(r._id), r]));
    rows = Array.from({ length: 5 }, (_, idx) => {
      const yr = selectedYear - 4 + idx;
      const entry = map.get(yr);
      return {
        period: String(yr),
        label: String(yr),
        count: entry?.count ?? 0,
        grossReceived: roundCurrency(entry?.grossReceived ?? 0),
        refunds: roundCurrency(entry?.refunds ?? 0),
        netIncome: roundCurrency(entry?.netIncome ?? 0),
        cash: roundCurrency(entry?.cash ?? 0),
        upi: roundCurrency(entry?.upi ?? 0),
        bankTransfer: roundCurrency(entry?.bankTransfer ?? 0),
      };
    });
  } else {
    const methodLabels: Record<string, string> = {
      cash: 'Cash',
      upi: 'UPI',
      bank_transfer: 'Bank Transfer',
      card: 'Card',
      cheque: 'Cheque',
    };
    rows = groupedRows.map((entry) => ({
      period: String(entry._id),
      label:
        query.type === 'payment_method'
          ? methodLabels[String(entry._id)] ?? String(entry._id)
          : String(entry._id),
      count: entry.count,
      grossReceived: roundCurrency(entry.grossReceived),
      refunds: roundCurrency(entry.refunds),
      netIncome: roundCurrency(entry.netIncome),
      cash: roundCurrency(entry.cash),
      upi: roundCurrency(entry.upi),
      bankTransfer: roundCurrency(entry.bankTransfer),
    }));
  }

  const rawTotals = totalsAgg[0];

  return {
    type: query.type,
    selectedYear,
    rangeStart,
    rangeEnd,
    rows,
    totals: {
      totalTransactions: rawTotals?.totalTransactions ?? 0,
      grossReceived: roundCurrency(rawTotals?.grossReceived ?? 0),
      totalRefunds: roundCurrency(rawTotals?.totalRefunds ?? 0),
      netIncome: roundCurrency(rawTotals?.netIncome ?? 0),
      cashTotal: roundCurrency(rawTotals?.cashTotal ?? 0),
      upiTotal: roundCurrency(rawTotals?.upiTotal ?? 0),
      bankTransferTotal: roundCurrency(rawTotals?.bankTransferTotal ?? 0),
    },
  };
}

export async function permanentlyDeleteIncome(id: string, force = false) {
  const payment = await Income.findById(id);
  if (!payment) {
    throw new AppError('Income payment record not found', 404);
  }

  const childRefundsCount = await Income.countDocuments({ parentPaymentId: payment._id });
  if (!force && (payment.workId || childRefundsCount > 0)) {
    throw new AppError(
      `Payment ${payment.receiptNumber} (${payment.paymentId}) ${
        payment.workId ? 'is linked to a repair work ' : ''
      }${childRefundsCount > 0 ? `and has ${childRefundsCount} refund record(s) ` : ''}. Confirm Force Delete to remove it and automatically recalculate the work's paid & pending balance.`,
      409
    );
  }

  await runWithOptionalTransaction(async (session) => {
    const parentId = payment.parentPaymentId;
    const isRefundEntry = payment.entryType === 'refund' && parentId;
    const workId = payment.workId;

    if (childRefundsCount > 0) {
      await Income.deleteMany(
        { parentPaymentId: payment._id },
        { session: session ?? undefined }
      );
    }

    await Income.deleteOne({ _id: payment._id }, { session: session ?? undefined });

    if (isRefundEntry) {
      const remainingRefundsAgg = await Income.aggregate<{ totalRefunded: number }>([
        { $match: { parentPaymentId: parentId, entryType: 'refund' } },
        { $group: { _id: null, totalRefunded: { $sum: '$amount' } } },
      ]).session(session);
      const totalRefunded = roundCurrency(remainingRefundsAgg[0]?.totalRefunded ?? 0);
      const parentDoc = await Income.findById(parentId).session(session);
      if (parentDoc) {
        parentDoc.refundedAmount = totalRefunded;
        if (totalRefunded <= 0) {
          parentDoc.status = 'completed';
        } else if (totalRefunded >= parentDoc.amount) {
          parentDoc.status = 'refunded';
        } else {
          parentDoc.status = 'partially_refunded';
        }
        await parentDoc.save({ session: session ?? undefined });
      }
    }

    if (workId) {
      const workIncomeAgg = await Income.aggregate<{ totalPaid: number }>([
        { $match: { workId } },
        { $group: { _id: null, totalPaid: { $sum: { $ifNull: ['$signedAmount', '$amount'] } } } },
      ]).session(session);
      const recalculatedPaid = Math.max(0, roundCurrency(workIncomeAgg[0]?.totalPaid ?? 0));
      const workDoc = await Work.findById(workId).session(session);
      if (workDoc) {
        workDoc.paidAmount = recalculatedPaid;
        await workDoc.save({ session: session ?? undefined });
      }
    }
  });

  return {
    id,
    paymentId: payment.paymentId,
    receiptNumber: payment.receiptNumber,
    recalculatedWork: Boolean(payment.workId),
  };
}
