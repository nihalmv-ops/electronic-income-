import mongoose, { Types } from 'mongoose';
import { env } from '../config/env';
import { runWithOptionalTransaction } from '../config/database';
import {
  Attendance,
  Employee,
  Expense,
  ExpenseCategoryModel,
  SalaryPayment,
  SalaryRecord,
  ensureDefaultExpenseCategories,
  type ISalaryRulesSnapshot,
} from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import { generateSalaryReceiptPdfBuffer, type PrintableSalaryReceiptData } from './pdfSalaryReceipt.service';
import type {
  AdjustSalaryRecordInput,
  CalculateSalaryInput,
  CancelSalaryPaymentInput,
  CreateSalaryPaymentInput,
  GenerateSalaryInput,
  ListSalariesQuery,
  ListSalaryPaymentsQuery,
  SalaryReportQuery,
} from '../validations/salary.validation';

let salaryIndexesSyncedPromise: Promise<void> | null = null;

async function ensureSalaryIndexesOnce(): Promise<void> {
  if (!salaryIndexesSyncedPromise) {
    salaryIndexesSyncedPromise = Promise.all([
      SalaryPayment.syncIndexes(),
      SalaryRecord.syncIndexes(),
    ])
      .then(() => undefined)
      .catch(() => {
        salaryIndexesSyncedPromise = null;
      });
  }
  await salaryIndexesSyncedPromise;
}

const DEFAULT_SALARY_RULES: ISalaryRulesSnapshot = {
  paidLeaveLimit: 2,
  weeklyOffPaid: true,
  halfDayWeight: 0.5,
  absentDeductionMode: 'prorata',
  overtimeHourlyRate: 0,
};

function parseMonthBoundaries(monthStr: string): {
  year: number;
  month: number;
  daysInMonth: number;
  utcStart: Date;
  utcEnd: Date;
} {
  const [yearStr, monthPartStr] = monthStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthPartStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const utcStart = new Date(Date.UTC(year, month - 1, 1));
  const utcEnd = new Date(Date.UTC(year, month, 1));
  return { year, month, daysInMonth, utcStart, utcEnd };
}

async function recomputeSalaryRecordPayments(
  salaryRecordId: Types.ObjectId,
  session: mongoose.ClientSession | null,
  action: 'payment_recorded' | 'payment_cancelled',
  amountDelta: number,
  reason: string | undefined,
  adminObjectId?: Types.ObjectId
) {
  const activePaymentsAgg = await SalaryPayment.aggregate<{ totalPaid: number }>([
    {
      $match: {
        salaryRecordId,
        status: 'paid',
      },
    },
    {
      $group: {
        _id: null,
        totalPaid: { $sum: '$netAmount' },
      },
    },
  ]).session(session);

  const totalPaid = roundCurrency(activePaymentsAgg[0]?.totalPaid ?? 0);
  const record = await SalaryRecord.findById(salaryRecordId).session(session);
  if (!record) return null;

  record.paidAmount = totalPaid;
  record.auditHistory.push({
    action,
    amountDelta,
    reason,
    performedBy: adminObjectId,
    performedAt: new Date(),
  });
  await record.save({ session: session ?? undefined });
  return record;
}

export async function calculateSalaryPreview(input: CalculateSalaryInput) {
  await ensureSalaryIndexesOnce();

  const employee = await Employee.findById(input.employeeId).lean();
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const rules: ISalaryRulesSnapshot = {
    ...DEFAULT_SALARY_RULES,
    ...(input.rules ?? {}),
  };

  const { daysInMonth, utcStart, utcEnd } = parseMonthBoundaries(input.salaryMonth);

  const [attendanceRows, existingRecord, activePayments] = await Promise.all([
    Attendance.find({
      employeeId: employee._id,
      date: { $gte: utcStart, $lt: utcEnd },
    }).lean(),
    SalaryRecord.findOne({
      employeeId: employee._id,
      salaryMonth: input.salaryMonth,
    }).lean(),
    SalaryPayment.find({
      employeeId: employee._id,
      paymentMonth: input.salaryMonth,
      status: 'paid',
    })
      .select('paymentId receiptNumber paymentType netAmount paymentDate paymentMethod')
      .lean(),
  ]);

  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveRawDays = 0;
  let weeklyOffDays = 0;
  let absentDays = 0;
  let overtimeHours = 0;

  for (const row of attendanceRows) {
    overtimeHours = roundCurrency(overtimeHours + (row.overtimeHours ?? 0));
    switch (row.status) {
      case 'present':
        presentDays += 1;
        break;
      case 'half_day':
        halfDays += 1;
        break;
      case 'paid_leave':
      case 'leave':
        paidLeaveRawDays += 1;
        break;
      case 'weekly_off':
        weeklyOffDays += 1;
        break;
      case 'absent':
        absentDays += 1;
        break;
    }
  }

  const paidLeaveDays = Math.min(paidLeaveRawDays, rules.paidLeaveLimit);
  const unpaidLeaveDays = Math.max(0, paidLeaveRawDays - rules.paidLeaveLimit);

  const baseSalaryRate =
    employee.salaryType === 'monthly'
      ? roundCurrency(employee.monthlySalary || employee.baseSalary)
      : roundCurrency(employee.dailyWage || employee.baseSalary);

  let eligiblePaidDays = 0;
  let grossBaseSalary = 0;
  let attendanceDeduction = 0;

  if (employee.salaryType === 'monthly') {
    eligiblePaidDays = roundCurrency(
      presentDays +
        halfDays * rules.halfDayWeight +
        paidLeaveDays +
        (rules.weeklyOffPaid ? weeklyOffDays : 0)
    );
    grossBaseSalary = baseSalaryRate;
    const unpaidEquivalentDays =
      absentDays +
      unpaidLeaveDays +
      halfDays * (1 - rules.halfDayWeight) +
      (rules.weeklyOffPaid ? 0 : weeklyOffDays);

    if (rules.absentDeductionMode === 'prorata' && baseSalaryRate > 0) {
      const perDayRate = baseSalaryRate / daysInMonth;
      attendanceDeduction = roundCurrency(unpaidEquivalentDays * perDayRate);
    }
  } else {
    // Daily wage employees are paid strictly on eligible paid working days (present + half-day + paid leave within limit)
    eligiblePaidDays = roundCurrency(presentDays + halfDays * rules.halfDayWeight + paidLeaveDays);
    grossBaseSalary = roundCurrency(eligiblePaidDays * baseSalaryRate);
    attendanceDeduction = 0;
  }

  const overtimePay = roundCurrency(overtimeHours * rules.overtimeHourlyRate);
  const bonusAdjustment = roundCurrency(input.bonusAdjustment ?? 0);
  const penaltyDeduction = roundCurrency(input.penaltyDeduction ?? 0);

  const rawEarned = roundCurrency(
    grossBaseSalary + overtimePay + bonusAdjustment - attendanceDeduction - penaltyDeduction
  );
  const earnedSalary = rawEarned < 0 ? 0 : rawEarned;

  const alreadyPaid = activePayments.reduce(
    (sum, p) => roundCurrency(sum + p.netAmount),
    0
  );
  const pendingAmount = Math.max(0, roundCurrency(earnedSalary - alreadyPaid));

  return {
    employee: {
      _id: employee._id,
      employeeCode: employee.employeeCode,
      name: employee.name,
      phone: employee.phone,
      role: employee.role,
      salaryType: employee.salaryType,
      baseSalaryRate,
    },
    salaryMonth: input.salaryMonth,
    rulesSnapshot: rules,
    attendanceBreakdown: {
      daysInMonth,
      presentDays,
      halfDays,
      paidLeaveDays,
      weeklyOffDays,
      absentDays,
      unpaidLeaveDays,
      eligiblePaidDays,
      overtimeHours,
    },
    grossBaseSalary,
    overtimePay,
    bonusAdjustment,
    attendanceDeduction,
    penaltyDeduction,
    earnedSalary,
    alreadyPaid,
    pendingAmount,
    existingRecord,
    existingPayments: activePayments,
  };
}

export async function generateMonthlySalary(input: GenerateSalaryInput, adminId?: string) {
  await ensureSalaryIndexesOnce();

  const existing = await SalaryRecord.findOne({
    employeeId: new mongoose.Types.ObjectId(input.employeeId),
    salaryMonth: input.salaryMonth,
  }).lean();

  if (existing) {
    throw new AppError(
      `Monthly salary record (${existing.salaryId}) is already generated for ${input.salaryMonth}`,
      409
    );
  }

  const preview = await calculateSalaryPreview({
    employeeId: input.employeeId,
    salaryMonth: input.salaryMonth,
    bonusAdjustment: input.bonusAdjustment,
    penaltyDeduction: input.penaltyDeduction,
    rules: input.rules,
  });

  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;

  const record = await runWithOptionalTransaction(async (session) => {
    const activeMonthPayments = await SalaryPayment.find({
      employeeId: new mongoose.Types.ObjectId(input.employeeId),
      paymentMonth: input.salaryMonth,
      status: 'paid',
    }).session(session);

    const paidAmount = activeMonthPayments.reduce(
      (sum, p) => roundCurrency(sum + p.netAmount),
      0
    );

    const [created] = await SalaryRecord.create(
      [
        {
          employeeId: new mongoose.Types.ObjectId(input.employeeId),
          salaryMonth: input.salaryMonth,
          salaryType: preview.employee.salaryType,
          baseSalaryRate: preview.employee.baseSalaryRate,
          rulesSnapshot: preview.rulesSnapshot,
          attendanceBreakdown: preview.attendanceBreakdown,
          grossBaseSalary: preview.grossBaseSalary,
          overtimePay: preview.overtimePay,
          bonusAdjustment: preview.bonusAdjustment,
          attendanceDeduction: preview.attendanceDeduction,
          penaltyDeduction: preview.penaltyDeduction,
          earnedSalary: preview.earnedSalary,
          paidAmount,
          adjustmentReason: input.adjustmentReason,
          notes: input.notes,
          generatedBy: adminObjectId,
          auditHistory: [
            {
              action: 'generated',
              newEarnedSalary: preview.earnedSalary,
              reason: input.adjustmentReason || 'Monthly payroll calculation generated',
              performedBy: adminObjectId,
              performedAt: new Date(),
            },
          ],
        },
      ],
      { session: session ?? undefined }
    );

    if (activeMonthPayments.length > 0) {
      await SalaryPayment.updateMany(
        {
          _id: { $in: activeMonthPayments.map((p) => p._id) },
        },
        { $set: { salaryRecordId: created._id } },
        { session: session ?? undefined }
      );
    }

    return created;
  });

  return SalaryRecord.findById(record._id)
    .populate('employeeId', 'employeeCode name phone role salaryType baseSalary isActive')
    .populate('generatedBy', 'name email')
    .lean();
}

export async function adjustSalaryRecord(
  id: string,
  input: AdjustSalaryRecordInput,
  adminId?: string
) {
  await ensureSalaryIndexesOnce();

  const record = await SalaryRecord.findById(id);
  if (!record) {
    throw new AppError('Salary record not found', 404);
  }

  const previousEarnedSalary = record.earnedSalary;

  if (input.bonusAdjustment !== undefined) {
    record.bonusAdjustment = roundCurrency(input.bonusAdjustment);
  }
  if (input.penaltyDeduction !== undefined) {
    record.penaltyDeduction = roundCurrency(input.penaltyDeduction);
  }
  if (input.notes !== undefined) {
    record.notes = input.notes;
  }
  record.adjustmentReason = input.reason;

  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;
  const candidateEarned = Math.max(
    0,
    roundCurrency(
      record.grossBaseSalary +
        record.overtimePay +
        record.bonusAdjustment -
        record.attendanceDeduction -
        record.penaltyDeduction
    )
  );

  record.auditHistory.push({
    action: 'adjusted',
    previousEarnedSalary,
    newEarnedSalary: candidateEarned,
    amountDelta: roundCurrency(candidateEarned - previousEarnedSalary),
    reason: input.reason,
    performedBy: adminObjectId,
    performedAt: new Date(),
  });

  await record.save();

  return SalaryRecord.findById(record._id)
    .populate('employeeId', 'employeeCode name phone role salaryType baseSalary isActive')
    .populate('generatedBy', 'name email')
    .lean();
}

export async function listSalaryRecords(query: ListSalariesQuery) {
  await ensureSalaryIndexesOnce();

  const filter: Record<string, unknown> = {};
  if (query.month) {
    filter.salaryMonth = query.month;
  } else if (query.year) {
    filter.salaryMonth = { $regex: `^${query.year}-` };
  }
  if (query.employeeId) {
    filter.employeeId = new mongoose.Types.ObjectId(query.employeeId);
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }

  const items = await SalaryRecord.find(filter)
    .sort({ salaryMonth: -1, createdAt: -1 })
    .populate('employeeId', 'employeeCode name phone role salaryType baseSalary monthlySalary dailyWage isActive')
    .populate('generatedBy', 'name email')
    .lean();

  const summary = items.reduce(
    (acc, item) => {
      acc.totalEarned = roundCurrency(acc.totalEarned + item.earnedSalary);
      acc.totalPaid = roundCurrency(acc.totalPaid + item.paidAmount);
      acc.totalPending = roundCurrency(acc.totalPending + item.pendingAmount);
      return acc;
    },
    { count: items.length, totalEarned: 0, totalPaid: 0, totalPending: 0 }
  );

  return { summary, items };
}

export async function recordSalaryPayment(input: CreateSalaryPaymentInput, adminId?: string) {
  await ensureSalaryIndexesOnce();
  await ensureDefaultExpenseCategories();

  if (input.idempotencyKey) {
    const existingIdem = await SalaryPayment.findOne({
      idempotencyKey: input.idempotencyKey.trim(),
    })
      .populate('employeeId', 'employeeCode name phone role salaryType')
      .lean();
    if (existingIdem) {
      return {
        payment: existingIdem,
        duplicatePrevented: true,
      };
    }
  }

  const employee = await Employee.findById(input.employeeId).lean();
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  if (input.transactionReference?.trim()) {
    const dupRef = await SalaryPayment.findOne({
      transactionReference: input.transactionReference.trim(),
    }).lean();
    if (dupRef) {
      throw new AppError('A salary payment with this transaction reference already exists', 409);
    }
  }

  const netAmount = roundCurrency(
    (input.baseAmount ?? 0) + (input.overtimeBonus ?? 0) - (input.deductions ?? 0)
  );
  if (netAmount <= 0) {
    throw new AppError('Net salary payment amount must be greater than zero', 400);
  }

  if (input.paymentType === 'salary') {
    const existingFullSalary = await SalaryPayment.findOne({
      employeeId: employee._id,
      paymentMonth: input.paymentMonth,
      status: 'paid',
      paymentType: 'salary',
    }).lean();

    if (existingFullSalary) {
      throw new AppError(
        `Full monthly salary payout (${existingFullSalary.paymentId}) already exists for ${employee.name} in ${input.paymentMonth}`,
        409
      );
    }
  }

  const salaryRecordFilter = input.salaryRecordId
    ? { _id: new mongoose.Types.ObjectId(input.salaryRecordId) }
    : { employeeId: employee._id, salaryMonth: input.paymentMonth };

  const targetSalaryRecord = await SalaryRecord.findOne(salaryRecordFilter).lean();
  if (input.salaryRecordId && !targetSalaryRecord) {
    throw new AppError('Referenced salary record not found', 404);
  }

  if (targetSalaryRecord) {
    if (targetSalaryRecord.employeeId.toString() !== employee._id.toString()) {
      throw new AppError('Salary record does not belong to the selected employee', 400);
    }
    if (
      input.paymentType !== 'advance' &&
      targetSalaryRecord.pendingAmount > 0 &&
      netAmount > targetSalaryRecord.pendingAmount + 0.01
    ) {
      throw new AppError(
        `Payment amount (${netAmount}) exceeds pending salary balance (${targetSalaryRecord.pendingAmount}). Use paymentType "advance" for extra advance payouts.`,
        400
      );
    }
  }

  const salaryCategory = await ExpenseCategoryModel.findOneAndUpdate(
    { slug: 'employee_salaries' },
    {
      $setOnInsert: {
        slug: 'employee_salaries',
        name: 'Employee salaries',
        description: 'Employee monthly payroll, daily wages, and salary advance payouts',
        isDefault: false,
        isActive: true,
      },
    },
    { new: true, upsert: true }
  ).lean();
  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;
  const paymentDate = input.paymentDate ?? new Date();

  const paymentTypeLabel =
    input.paymentType === 'advance'
      ? 'Advance'
      : input.paymentType === 'partial'
        ? 'Partial Salary'
        : 'Monthly Salary';

  let createdPaymentId: Types.ObjectId | null = null;
  let createdExpenseId: Types.ObjectId | null = null;

  try {
    const result = await runWithOptionalTransaction(async (session) => {
      const [paymentDoc] = await SalaryPayment.create(
        [
          {
            employeeId: employee._id,
            salaryRecordId: targetSalaryRecord?._id,
            paymentMonth: input.paymentMonth,
            paymentType: input.paymentType,
            baseAmount: input.baseAmount,
            overtimeBonus: input.overtimeBonus ?? 0,
            deductions: input.deductions ?? 0,
            netAmount,
            paymentDate,
            paymentMethod: input.paymentMethod,
            transactionReference: input.transactionReference?.trim() || undefined,
            idempotencyKey: input.idempotencyKey?.trim() || undefined,
            status: 'paid',
            notes: input.notes,
            paidBy: adminObjectId,
            auditHistory: [
              {
                action: 'created',
                amount: netAmount,
                reason: `${paymentTypeLabel} payout recorded`,
                performedBy: adminObjectId,
                performedAt: new Date(),
              },
            ],
          },
        ],
        { session: session ?? undefined }
      );
      createdPaymentId = paymentDoc._id;

      // Record exactly ONE linked Expense transaction in Expense ledger
      const [expenseDoc] = await Expense.create(
        [
          {
            title: `${paymentTypeLabel} - ${employee.name} (${input.paymentMonth})`,
            description: `${paymentTypeLabel} payout to ${employee.name} (${employee.employeeCode}) for ${input.paymentMonth}. Voucher ${paymentDoc.receiptNumber}.`,
            category: 'employee_salaries',
            categoryId: salaryCategory?._id,
            categoryName: salaryCategory?.name ?? 'Employee salaries',
            amount: paymentDoc.netAmount,
            expenseDate: paymentDoc.paymentDate,
            paymentMethod: paymentDoc.paymentMethod,
            vendorName: employee.name,
            isSalaryPayment: true,
            salaryPaymentId: paymentDoc._id,
            receiptReference: paymentDoc.receiptNumber,
            notes: input.notes,
            recordedBy: adminObjectId,
            auditHistory: [
              {
                action: 'created',
                newAmount: paymentDoc.netAmount,
                newCategory: 'employee_salaries',
                reason: `Auto-linked from salary payment ${paymentDoc.paymentId}`,
                performedBy: adminObjectId,
                performedAt: new Date(),
              },
            ],
          },
        ],
        { session: session ?? undefined }
      );
      createdExpenseId = expenseDoc._id;

      paymentDoc.linkedExpenseId = expenseDoc._id;
      await paymentDoc.save({ session: session ?? undefined });

      if (targetSalaryRecord) {
        await recomputeSalaryRecordPayments(
          targetSalaryRecord._id,
          session,
          'payment_recorded',
          paymentDoc.netAmount,
          `${paymentTypeLabel} payment ${paymentDoc.paymentId}`,
          adminObjectId
        );
      }

      return paymentDoc;
    });

    const populatedPayment = await SalaryPayment.findById(result._id)
      .populate('employeeId', 'employeeCode name phone role salaryType')
      .populate('salaryRecordId', 'salaryId earnedSalary paidAmount pendingAmount status')
      .populate('linkedExpenseId', 'expenseId categoryName amount')
      .lean();

    return {
      payment: populatedPayment,
      duplicatePrevented: false,
    };
  } catch (error) {
    // Rollback compensation on standalone MongoDB if a partial step failed
    if (createdExpenseId) {
      await Expense.deleteOne({ _id: createdExpenseId }).catch(() => undefined);
    }
    if (createdPaymentId) {
      await SalaryPayment.deleteOne({ _id: createdPaymentId }).catch(() => undefined);
    }
    throw error;
  }
}

export async function cancelSalaryPayment(
  paymentId: string,
  input: CancelSalaryPaymentInput,
  adminId?: string
) {
  await ensureSalaryIndexesOnce();

  const payment = await SalaryPayment.findById(paymentId);
  if (!payment) {
    throw new AppError('Salary payment not found', 404);
  }
  if (payment.status === 'cancelled') {
    throw new AppError('Salary payment is already cancelled', 400);
  }

  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;

  await runWithOptionalTransaction(async (session) => {
    payment.status = 'cancelled';
    payment.cancellationReason = input.reason;
    payment.cancelledAt = new Date();
    payment.auditHistory.push({
      action: 'cancelled',
      amount: payment.netAmount,
      reason: input.reason,
      performedBy: adminObjectId,
      performedAt: new Date(),
    });
    await payment.save({ session: session ?? undefined });

    if (payment.linkedExpenseId) {
      const expense = await Expense.findById(payment.linkedExpenseId).session(session);
      if (expense && !expense.isArchived) {
        expense.isArchived = true;
        expense.archivedAt = new Date();
        expense.auditHistory.push({
          action: 'archived',
          previousAmount: expense.amount,
          newAmount: expense.amount,
          reason: `Salary payment ${payment.paymentId} cancelled: ${input.reason}`,
          performedBy: adminObjectId,
          performedAt: new Date(),
        });
        await expense.save({ session: session ?? undefined });
      }
    }

    if (payment.salaryRecordId) {
      await recomputeSalaryRecordPayments(
        payment.salaryRecordId,
        session,
        'payment_cancelled',
        -payment.netAmount,
        `Cancelled ${payment.paymentId}: ${input.reason}`,
        adminObjectId
      );
    }
  });

  return SalaryPayment.findById(payment._id)
    .populate('employeeId', 'employeeCode name phone role salaryType')
    .populate('salaryRecordId', 'salaryId earnedSalary paidAmount pendingAmount status')
    .populate('linkedExpenseId', 'expenseId isArchived amount')
    .lean();
}

export async function listSalaryPayments(query: ListSalaryPaymentsQuery) {
  await ensureSalaryIndexesOnce();

  const filter: Record<string, unknown> = {};
  if (query.month) {
    filter.paymentMonth = query.month;
  } else if (query.year) {
    filter.paymentMonth = { $regex: `^${query.year}-` };
  }
  if (query.employeeId) {
    filter.employeeId = new mongoose.Types.ObjectId(query.employeeId);
  }
  if (query.paymentType && query.paymentType !== 'all') {
    filter.paymentType = query.paymentType;
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }

  const items = await SalaryPayment.find(filter)
    .sort({ paymentDate: -1, createdAt: -1 })
    .populate('employeeId', 'employeeCode name phone role salaryType')
    .populate('salaryRecordId', 'salaryId earnedSalary paidAmount pendingAmount status')
    .populate('linkedExpenseId', 'expenseId isArchived amount')
    .lean();

  const summary = items.reduce(
    (acc, item) => {
      if (item.status === 'paid') {
        acc.totalPaid = roundCurrency(acc.totalPaid + item.netAmount);
        if (item.paymentType === 'advance') {
          acc.totalAdvances = roundCurrency(acc.totalAdvances + item.netAmount);
        }
        acc.paidCount += 1;
      } else {
        acc.cancelledCount += 1;
      }
      return acc;
    },
    { totalPaid: 0, totalAdvances: 0, paidCount: 0, cancelledCount: 0 }
  );

  return { summary, items };
}

export async function getSalaryReceiptData(paymentId: string): Promise<PrintableSalaryReceiptData> {
  await ensureSalaryIndexesOnce();

  const payment = await SalaryPayment.findById(paymentId)
    .populate<{
      employeeId: {
        _id: Types.ObjectId;
        employeeCode: string;
        name: string;
        phone: string;
        role: string;
        salaryType: string;
        monthlySalary: number;
        dailyWage: number;
        baseSalary: number;
      } | null;
    }>('employeeId', 'employeeCode name phone role salaryType monthlySalary dailyWage baseSalary')
    .lean();

  if (!payment || !payment.employeeId) {
    throw new AppError('Salary payment voucher not found', 404);
  }

  const emp = payment.employeeId;

  const [salaryRecord, siblingPayments] = await Promise.all([
    payment.salaryRecordId
      ? SalaryRecord.findById(payment.salaryRecordId).lean()
      : SalaryRecord.findOne({ employeeId: emp._id, salaryMonth: payment.paymentMonth }).lean(),
    SalaryPayment.find({
      employeeId: emp._id,
      paymentMonth: payment.paymentMonth,
      status: 'paid',
      createdAt: { $lt: payment.createdAt },
    })
      .select('netAmount')
      .lean(),
  ]);

  const previousPayments = siblingPayments.reduce(
    (sum, p) => roundCurrency(sum + p.netAmount),
    0
  );
  const currentPayment = payment.status === 'paid' ? payment.netAmount : 0;
  const earnedSalary = salaryRecord?.earnedSalary ?? roundCurrency(emp.monthlySalary || emp.baseSalary);
  const totalSettledSoFar = salaryRecord?.paidAmount ?? roundCurrency(previousPayments + currentPayment);
  const remainingBalance =
    salaryRecord?.pendingAmount ?? Math.max(0, roundCurrency(earnedSalary - totalSettledSoFar));

  return {
    business: {
      name: env.BUSINESS_NAME,
      phone: env.BUSINESS_PHONE,
      address: env.BUSINESS_ADDRESS,
    },
    payment: {
      _id: payment._id.toString(),
      paymentId: payment.paymentId,
      receiptNumber: payment.receiptNumber || payment.paymentId,
      paymentType: payment.paymentType,
      paymentMonth: payment.paymentMonth,
      status: payment.status,
      baseAmount: payment.baseAmount,
      overtimeBonus: payment.overtimeBonus,
      deductions: payment.deductions,
      netAmount: payment.netAmount,
      paymentMethod: payment.paymentMethod,
      paymentDate: payment.paymentDate,
      transactionReference: payment.transactionReference,
      notes: payment.notes,
    },
    employee: {
      employeeCode: emp.employeeCode,
      name: emp.name,
      phone: emp.phone,
      role: emp.role,
      salaryType: emp.salaryType,
    },
    financials: {
      earnedSalary,
      previousPayments,
      currentPayment,
      remainingBalance,
    },
  };
}

export async function getSalaryReceiptPdf(paymentId: string): Promise<{
  buffer: Buffer;
  fileName: string;
}> {
  const receiptData = await getSalaryReceiptData(paymentId);
  const buffer = await generateSalaryReceiptPdfBuffer(receiptData);
  const safeReceipt = receiptData.payment.receiptNumber.replace(/[^A-Za-z0-9_-]/g, '');
  return {
    buffer,
    fileName: `${safeReceipt || receiptData.payment.paymentId}.pdf`,
  };
}

export async function getSalaryReports(query: SalaryReportQuery) {
  await ensureSalaryIndexesOnce();

  const selectedYear = query.year ?? new Date().getFullYear();
  const empFilter: Record<string, unknown> = {};
  if (query.employeeId) {
    empFilter._id = new mongoose.Types.ObjectId(query.employeeId);
  }

  const recordFilter: Record<string, unknown> = {};
  const paymentFilter: Record<string, unknown> = {};

  if (query.employeeId) {
    const empObjId = new mongoose.Types.ObjectId(query.employeeId);
    recordFilter.employeeId = empObjId;
    paymentFilter.employeeId = empObjId;
  }

  if (query.month) {
    recordFilter.salaryMonth = query.month;
    paymentFilter.paymentMonth = query.month;
  }

  const [employees, salaryRecords, salaryPayments] = await Promise.all([
    Employee.find(empFilter)
      .sort({ isActive: -1, name: 1 })
      .select('employeeCode name phone role salaryType baseSalary monthlySalary dailyWage isActive')
      .lean(),
    SalaryRecord.find(recordFilter).sort({ salaryMonth: -1 }).lean(),
    SalaryPayment.find(paymentFilter)
      .sort({ paymentDate: -1 })
      .populate('employeeId', 'employeeCode name phone role salaryType')
      .lean(),
  ]);

  let totalEarned = 0;
  let totalOutstanding = 0;
  let totalPaid = 0;
  let totalAdvances = 0;
  let cancelledCount = 0;

  const yearRecords = query.month
    ? salaryRecords
    : salaryRecords.filter((r) => r.salaryMonth.startsWith(`${selectedYear}-`));
  const yearPayments = query.month
    ? salaryPayments
    : salaryPayments.filter((p) => p.paymentMonth.startsWith(`${selectedYear}-`));

  for (const rec of yearRecords) {
    totalEarned = roundCurrency(totalEarned + rec.earnedSalary);
    totalOutstanding = roundCurrency(totalOutstanding + rec.pendingAmount);
  }

  const advancePayments: Array<unknown> = [];
  for (const pay of yearPayments) {
    if (pay.status === 'paid') {
      totalPaid = roundCurrency(totalPaid + pay.netAmount);
      if (pay.paymentType === 'advance') {
        totalAdvances = roundCurrency(totalAdvances + pay.netAmount);
        advancePayments.push(pay);
      }
    } else {
      cancelledCount += 1;
    }
  }

  // Monthly breakdown (12 months for selectedYear)
  const monthlyMap = new Map<
    string,
    { month: string; earned: number; paid: number; advances: number; pending: number; paymentCount: number }
  >();
  for (let m = 1; m <= 12; m += 1) {
    const monthStr = `${selectedYear}-${String(m).padStart(2, '0')}`;
    monthlyMap.set(monthStr, {
      month: monthStr,
      earned: 0,
      paid: 0,
      advances: 0,
      pending: 0,
      paymentCount: 0,
    });
  }

  for (const rec of salaryRecords) {
    const bucket = monthlyMap.get(rec.salaryMonth);
    if (bucket) {
      bucket.earned = roundCurrency(bucket.earned + rec.earnedSalary);
      bucket.pending = roundCurrency(bucket.pending + rec.pendingAmount);
    }
  }
  for (const pay of salaryPayments) {
    if (pay.status !== 'paid') continue;
    const bucket = monthlyMap.get(pay.paymentMonth);
    if (bucket) {
      bucket.paid = roundCurrency(bucket.paid + pay.netAmount);
      bucket.paymentCount += 1;
      if (pay.paymentType === 'advance') {
        bucket.advances = roundCurrency(bucket.advances + pay.netAmount);
      }
    }
  }

  // Yearly breakdown across all years
  const yearlyMap = new Map<
    number,
    { year: number; earned: number; paid: number; advances: number; pending: number; paymentCount: number }
  >();
  for (const rec of salaryRecords) {
    const yr = Number(rec.salaryMonth.split('-')[0]);
    const bucket = yearlyMap.get(yr) ?? {
      year: yr,
      earned: 0,
      paid: 0,
      advances: 0,
      pending: 0,
      paymentCount: 0,
    };
    bucket.earned = roundCurrency(bucket.earned + rec.earnedSalary);
    bucket.pending = roundCurrency(bucket.pending + rec.pendingAmount);
    yearlyMap.set(yr, bucket);
  }
  for (const pay of salaryPayments) {
    if (pay.status !== 'paid') continue;
    const yr = Number(pay.paymentMonth.split('-')[0]);
    const bucket = yearlyMap.get(yr) ?? {
      year: yr,
      earned: 0,
      paid: 0,
      advances: 0,
      pending: 0,
      paymentCount: 0,
    };
    bucket.paid = roundCurrency(bucket.paid + pay.netAmount);
    bucket.paymentCount += 1;
    if (pay.paymentType === 'advance') {
      bucket.advances = roundCurrency(bucket.advances + pay.netAmount);
    }
    yearlyMap.set(yr, bucket);
  }

  // Employee-wise breakdown (scoped to selectedYear/month)
  const empEarnedMap = new Map<string, { earned: number; pending: number; records: number }>();
  for (const rec of yearRecords) {
    const empId = rec.employeeId.toString();
    const cur = empEarnedMap.get(empId) ?? { earned: 0, pending: 0, records: 0 };
    cur.earned = roundCurrency(cur.earned + rec.earnedSalary);
    cur.pending = roundCurrency(cur.pending + rec.pendingAmount);
    cur.records += 1;
    empEarnedMap.set(empId, cur);
  }

  const empPaidMap = new Map<string, { paid: number; advances: number; payments: number }>();
  for (const pay of yearPayments) {
    if (pay.status !== 'paid') continue;
    const empId =
      typeof pay.employeeId === 'object' && pay.employeeId !== null && '_id' in pay.employeeId
        ? String((pay.employeeId as { _id: unknown })._id)
        : String(pay.employeeId);
    const cur = empPaidMap.get(empId) ?? { paid: 0, advances: 0, payments: 0 };
    cur.paid = roundCurrency(cur.paid + pay.netAmount);
    cur.payments += 1;
    if (pay.paymentType === 'advance') {
      cur.advances = roundCurrency(cur.advances + pay.netAmount);
    }
    empPaidMap.set(empId, cur);
  }

  const employeeBreakdown = employees.map((emp) => {
    const id = emp._id.toString();
    const earned = empEarnedMap.get(id) ?? { earned: 0, pending: 0, records: 0 };
    const paid = empPaidMap.get(id) ?? { paid: 0, advances: 0, payments: 0 };
    return {
      employeeId: emp._id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      role: emp.role,
      salaryType: emp.salaryType,
      baseSalaryRate:
        emp.salaryType === 'monthly'
          ? emp.monthlySalary || emp.baseSalary
          : emp.dailyWage || emp.baseSalary,
      isActive: emp.isActive,
      totalEarned: earned.earned,
      totalPaid: paid.paid,
      totalAdvances: paid.advances,
      outstandingSalary: earned.pending,
      recordsCount: earned.records,
      paymentsCount: paid.payments,
    };
  });

  return {
    filter: {
      year: selectedYear,
      month: query.month ?? null,
      employeeId: query.employeeId ?? null,
    },
    summary: {
      totalEarned,
      totalPaid,
      totalAdvances,
      totalOutstanding,
      cancelledCount,
      generatedRecordsCount: yearRecords.length,
      paidTransactionsCount: yearPayments.filter((p) => p.status === 'paid').length,
    },
    monthlyBreakdown: Array.from(monthlyMap.values()),
    yearlyBreakdown: Array.from(yearlyMap.values()).sort((a, b) => b.year - a.year),
    employeeBreakdown,
    advanceReport: {
      totalAdvances,
      count: advancePayments.length,
      items: advancePayments,
    },
  };
}

export async function deleteSalaryRecord(id: string, force = false) {
  await ensureSalaryIndexesOnce();

  const record = await SalaryRecord.findById(id).lean();
  if (!record) {
    throw new AppError('Salary record not found', 404);
  }

  const linkedPaymentsCount = await SalaryPayment.countDocuments({
    salaryRecordId: record._id,
    status: 'paid',
  });

  if (!force && linkedPaymentsCount > 0) {
    throw new AppError(
      `Salary record ${record.salaryId} has ${linkedPaymentsCount} active salary payment voucher(s) totaling ${record.paidAmount}. Confirm Force Delete to remove this monthly salary record and unlink those vouchers.`,
      409
    );
  }

  await runWithOptionalTransaction(async (session) => {
    await SalaryPayment.updateMany(
      { salaryRecordId: record._id },
      { $unset: { salaryRecordId: '' } },
      { session: session ?? undefined }
    );
    await SalaryRecord.deleteOne({ _id: record._id }, { session: session ?? undefined });
  });

  return {
    id,
    salaryId: record.salaryId,
  };
}

export async function deleteSalaryPayment(paymentId: string, force = false, adminId?: string) {
  await ensureSalaryIndexesOnce();

  const payment = await SalaryPayment.findById(paymentId).lean();
  if (!payment) {
    throw new AppError('Salary payment voucher not found', 404);
  }

  if (!force && (payment.linkedExpenseId || payment.salaryRecordId)) {
    throw new AppError(
      `Salary voucher ${payment.receiptNumber || payment.paymentId} is linked to a business expense and/or monthly salary record. Confirm Force Delete to remove the voucher, delete its linked expense, and recalculate pending salary.`,
      409
    );
  }

  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;

  await runWithOptionalTransaction(async (session) => {
    if (payment.linkedExpenseId) {
      await Expense.deleteOne(
        { _id: payment.linkedExpenseId },
        { session: session ?? undefined }
      );
    }
    await SalaryPayment.deleteOne({ _id: payment._id }, { session: session ?? undefined });

    if (payment.salaryRecordId) {
      await recomputeSalaryRecordPayments(
        payment.salaryRecordId,
        session,
        'payment_cancelled',
        -payment.netAmount,
        `Voucher ${payment.paymentId} permanently deleted`,
        adminObjectId
      );
    }
  });

  return {
    id: paymentId,
    paymentId: payment.paymentId,
  };
}
