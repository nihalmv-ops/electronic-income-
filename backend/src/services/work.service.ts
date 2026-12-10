import mongoose, { Types } from 'mongoose';
import { runWithOptionalTransaction } from '../config/database';
import {
  Customer,
  Employee,
  Expense,
  ExpenseCategoryModel,
  Income,
  Work,
  ensureDefaultExpenseCategories,
  normalizePhoneDigits,
  type IWorkEmployeeAssignment,
} from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import type {
  AssignWorkEmployeesInput,
  CreateWorkInput,
  ListWorksQuery,
  QuickCompleteWorkInput,
  UpdateWorkInput,
  UpdateWorkStatusInput,
} from '../validations/work.validation';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
    throw new AppError(`Invalid date filter value: ${value}`, 400);
  }
  return parsed;
}

async function validateCustomerReference(customerId: string) {
  const customer = await Customer.findById(customerId).lean();
  if (!customer) {
    throw new AppError('Selected customer was not found', 404);
  }
  if (customer.isArchived) {
    throw new AppError('Cannot assign a repair work to an archived customer', 400);
  }
  return customer;
}

async function validateEmployeeReferences(employeeIds: string[]): Promise<Types.ObjectId[]> {
  const uniqueIds = Array.from(new Set(employeeIds));
  if (uniqueIds.length === 0) {
    return [];
  }

  const found = await Employee.find({
    _id: { $in: uniqueIds },
    isActive: true,
  })
    .select('_id')
    .lean();

  if (found.length !== uniqueIds.length) {
    throw new AppError('One or more selected employees do not exist or are inactive', 400);
  }

  return uniqueIds.map((id) => new Types.ObjectId(id));
}

function syncAssignmentHistory(
  existingHistory: IWorkEmployeeAssignment[],
  nextEmployeeIds: Types.ObjectId[],
  notes?: string
): IWorkEmployeeAssignment[] {
  const now = new Date();
  const nextIdSet = new Set(nextEmployeeIds.map((id) => id.toString()));
  const updatedHistory: IWorkEmployeeAssignment[] = [];
  const currentlyActiveSet = new Set<string>();

  for (const entry of existingHistory) {
    const empIdStr = entry.employeeId.toString();
    if (entry.isActive && !nextIdSet.has(empIdStr)) {
      updatedHistory.push({
        ...entry,
        isActive: false,
        unassignedAt: now,
      });
    } else {
      if (entry.isActive) {
        currentlyActiveSet.add(empIdStr);
      }
      updatedHistory.push(entry);
    }
  }

  for (const empObjectId of nextEmployeeIds) {
    const empIdStr = empObjectId.toString();
    if (!currentlyActiveSet.has(empIdStr)) {
      updatedHistory.push({
        employeeId: empObjectId,
        assignedAt: now,
        isActive: true,
        ...(notes ? { notes } : {}),
      });
    }
  }

  return updatedHistory;
}

const MATERIAL_CATEGORY_SLUGS = new Set(['electrical_materials', 'materials']);

export interface WorkProfitSummary {
  totalCustomerBill: number;
  cashReceived: number;
  outstandingBalance: number;
  workEstimatedMaterialCost: number;
  linkedMaterialExpenses: number;
  linkedOtherExpenses: number;
  effectiveMaterialCost: number;
  reconciledDirectCost: number;
  materialProfit: number;
  serviceAndOtherRevenue: number;
  billedProfit: number;
  billedMarginPercent: number;
  realizedProfit: number;
  estimatedStaffCost: number;
  netProfitAfterStaff: number;
  realizedProfitAfterStaff: number;
  doubleCountingPrevented: boolean;
}

async function computeWorkProfitMap(
  works: Array<{
    _id: Types.ObjectId;
    assignedEmployeeIds?: Array<Types.ObjectId | { _id: Types.ObjectId }>;
    workingDays?: number;
    materialCost?: number;
    materialCustomerCharge?: number;
    laborCharge?: number;
    otherCharges?: number;
    discount?: number;
    totalAmount: number;
    paidAmount: number;
  }>
): Promise<Map<string, WorkProfitSummary>> {
  const result = new Map<string, WorkProfitSummary>();
  if (works.length === 0) return result;

  const workIds = works.map((w) => w._id);
  const empIdSet = new Set<string>();
  for (const w of works) {
    for (const empRef of w.assignedEmployeeIds ?? []) {
      const id =
        typeof empRef === 'object' && empRef !== null && '_id' in empRef
          ? empRef._id.toString()
          : String(empRef);
      if (mongoose.Types.ObjectId.isValid(id)) {
        empIdSet.add(id);
      }
    }
  }

  const [expenseRows, employeeRows] = await Promise.all([
    Expense.find({
      workId: { $in: workIds },
      isArchived: { $ne: true },
    })
      .select('workId category amount')
      .lean(),
    empIdSet.size > 0
      ? Employee.find({ _id: { $in: Array.from(empIdSet) } })
          .select('salaryType baseSalary monthlySalary dailyWage')
          .lean()
      : Promise.resolve([]),
  ]);

  const expensesByWork = new Map<string, { material: number; other: number }>();
  for (const exp of expenseRows) {
    if (!exp.workId) continue;
    const key = exp.workId.toString();
    const bucket = expensesByWork.get(key) ?? { material: 0, other: 0 };
    if (MATERIAL_CATEGORY_SLUGS.has(exp.category)) {
      bucket.material = roundCurrency(bucket.material + exp.amount);
    } else {
      bucket.other = roundCurrency(bucket.other + exp.amount);
    }
    expensesByWork.set(key, bucket);
  }

  const employeeDailyRateMap = new Map<string, number>();
  for (const emp of employeeRows) {
    const rate =
      emp.salaryType === 'daily'
        ? emp.dailyWage || emp.baseSalary
        : roundCurrency((emp.monthlySalary || emp.baseSalary) / 30);
    employeeDailyRateMap.set(emp._id.toString(), rate);
  }

  for (const work of works) {
    const id = work._id.toString();
    const expBucket = expensesByWork.get(id) ?? { material: 0, other: 0 };
    const workEstMat = roundCurrency(work.materialCost ?? 0);
    const linkedMat = expBucket.material;
    const linkedOther = expBucket.other;
    const usesActualMatReceipts = linkedMat > 0;
    const effectiveMaterialCost = usesActualMatReceipts ? linkedMat : workEstMat;
    const reconciledDirectCost = roundCurrency(effectiveMaterialCost + linkedOther);

    const days = work.workingDays && work.workingDays > 0 ? work.workingDays : 1;
    let estimatedStaffCost = 0;
    for (const empRef of work.assignedEmployeeIds ?? []) {
      const empId =
        typeof empRef === 'object' && empRef !== null && '_id' in empRef
          ? empRef._id.toString()
          : String(empRef);
      const dailyRate = employeeDailyRateMap.get(empId) ?? 0;
      estimatedStaffCost = roundCurrency(estimatedStaffCost + dailyRate * days);
    }

    const totalCustomerBill = roundCurrency(work.totalAmount);
    const cashReceived = roundCurrency(work.paidAmount);
    const outstandingBalance = roundCurrency(Math.max(0, totalCustomerBill - cashReceived));
    const materialProfit = roundCurrency((work.materialCustomerCharge ?? 0) - effectiveMaterialCost);
    const serviceAndOtherRevenue = roundCurrency(
      (work.laborCharge ?? 0) + (work.otherCharges ?? 0) - (work.discount ?? 0)
    );
    const billedProfit = roundCurrency(totalCustomerBill - reconciledDirectCost);
    const billedMarginPercent =
      totalCustomerBill > 0 ? roundCurrency((billedProfit / totalCustomerBill) * 100) : 0;
    const realizedProfit = roundCurrency(cashReceived - reconciledDirectCost);

    result.set(id, {
      totalCustomerBill,
      cashReceived,
      outstandingBalance,
      workEstimatedMaterialCost: workEstMat,
      linkedMaterialExpenses: linkedMat,
      linkedOtherExpenses: linkedOther,
      effectiveMaterialCost,
      reconciledDirectCost,
      materialProfit,
      serviceAndOtherRevenue,
      billedProfit,
      billedMarginPercent,
      realizedProfit,
      estimatedStaffCost,
      netProfitAfterStaff: roundCurrency(billedProfit - estimatedStaffCost),
      realizedProfitAfterStaff: roundCurrency(realizedProfit - estimatedStaffCost),
      doubleCountingPrevented: usesActualMatReceipts && workEstMat > 0,
    });
  }

  return result;
}

function serializeWorkFinancials<
  T extends { totalAmount: number; paidAmount: number; _id: Types.ObjectId | string }
>(work: T, profitSummary?: WorkProfitSummary) {
  return {
    ...work,
    _id: work._id.toString(),
    balanceAmount: roundCurrency(Math.max(0, work.totalAmount - work.paidAmount)),
    ...(profitSummary ? { profitSummary } : {}),
  };
}

export async function createWork(input: CreateWorkInput, adminId: string) {
  await validateCustomerReference(input.customerId);
  const employeeObjectIds = await validateEmployeeReferences(input.assignedEmployeeIds);

  const initialStatus =
    input.status ?? (employeeObjectIds.length > 0 ? 'assigned' : 'new');

  const now = new Date();
  const assignmentHistory: IWorkEmployeeAssignment[] = employeeObjectIds.map((empId) => ({
    employeeId: empId,
    assignedAt: now,
    isActive: true,
  }));

  const work = await Work.create({
    customerId: new Types.ObjectId(input.customerId),
    assignedEmployeeIds: employeeObjectIds,
    assignmentHistory,
    title: input.title,
    description: input.description,
    serviceType: input.serviceType,
    locationAddress: input.locationAddress,
    priority: input.priority,
    status: initialStatus,
    registrationDate: now,
    scheduledDate: input.scheduledDate,
    actualStartDate: input.actualStartDate,
    completedDate: input.completedDate,
    workingDays: input.workingDays ?? 0,
    materials: input.materials.map((m) => ({
      name: m.name,
      quantity: m.quantity,
      unitCost: roundCurrency(m.unitCost),
      totalCost: roundCurrency(m.quantity * m.unitCost),
      customerCharge: roundCurrency(m.customerCharge),
    })),
    materialCost: input.materialCost,
    materialCustomerCharge: input.materialCustomerCharge,
    laborCharge: input.laborCharge,
    otherCharges: input.otherCharges,
    discount: input.discount,
    // Always start with zero paidAmount; actual customer payments are recorded separately
    paidAmount: 0,
    notes: input.notes,
    createdBy: new Types.ObjectId(adminId),
  });

  return getWorkById(work._id.toString());
}

export async function listWorks(query: ListWorksQuery) {
  const filter: Record<string, unknown> = {};

  if (query.completedOnly) {
    filter.status = 'completed';
  } else if (query.status !== 'all') {
    if (query.status === 'new') {
      filter.status = { $in: ['new', 'pending'] };
    } else {
      filter.status = query.status;
    }
  }

  if (query.customerId) {
    filter.customerId = new mongoose.Types.ObjectId(query.customerId);
  }

  if (query.employeeId) {
    filter.assignedEmployeeIds = new mongoose.Types.ObjectId(query.employeeId);
  }

  if (query.pendingPaymentsOnly) {
    filter.status = { $ne: 'cancelled' };
    filter.$expr = { $gt: ['$totalAmount', '$paidAmount'] };
  }

  const dateColumnMap: Record<ListWorksQuery['dateField'], string> = {
    scheduled: 'scheduledDate',
    registration: 'registrationDate',
    completed: 'completedDate',
  };
  const dateColumn = dateColumnMap[query.dateField];

  if (query.date) {
    const start = parseDateBoundary(query.date, false);
    const end = parseDateBoundary(query.date, true);
    filter[dateColumn] = { $gte: start, $lt: end };
  } else if (query.dateFrom || query.dateTo) {
    const range: Record<string, Date> = {};
    if (query.dateFrom) {
      range.$gte = parseDateBoundary(query.dateFrom, false);
    }
    if (query.dateTo) {
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo);
      range[isDateOnly ? '$lt' : '$lte'] = parseDateBoundary(query.dateTo, isDateOnly);
    }
    filter[dateColumn] = range;
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const matchingCustomers = await Customer.find({
      $or: [
        { name: { $regex: escaped, $options: 'i' } },
        { customerId: { $regex: escaped, $options: 'i' } },
        { phone: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();

    const searchOr: Record<string, unknown>[] = [
      { workNumber: { $regex: escaped, $options: 'i' } },
      { title: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { locationAddress: { $regex: escaped, $options: 'i' } },
    ];

    if (matchingCustomers.length > 0) {
      searchOr.push({
        customerId: { $in: matchingCustomers.map((c) => c._id) },
      });
    }

    filter.$or = searchOr;
  }

  const skip = (query.page - 1) * query.limit;

  const [items, totalItems, statusCountsAgg, pendingPaymentsCount, completedWorksAll] = await Promise.all([
    Work.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('customerId', 'customerId name phone location')
      .populate('assignedEmployeeIds', 'employeeCode name role phone')
      .lean(),
    Work.countDocuments(filter),
    Work.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Work.countDocuments({
      status: { $ne: 'cancelled' },
      $expr: { $gt: ['$totalAmount', '$paidAmount'] },
    }),
    Work.find({ status: 'completed' })
      .select('_id assignedEmployeeIds workingDays materialCost materialCustomerCharge laborCharge otherCharges discount totalAmount paidAmount')
      .lean(),
  ]);

  const [itemProfitMap, completedProfitMap] = await Promise.all([
    computeWorkProfitMap(items),
    computeWorkProfitMap(completedWorksAll),
  ]);

  let completedBilled = 0;
  let completedReceived = 0;
  let completedDirectCost = 0;
  let completedBilledProfit = 0;
  let completedRealizedProfit = 0;
  for (const profit of completedProfitMap.values()) {
    completedBilled = roundCurrency(completedBilled + profit.totalCustomerBill);
    completedReceived = roundCurrency(completedReceived + profit.cashReceived);
    completedDirectCost = roundCurrency(completedDirectCost + profit.reconciledDirectCost);
    completedBilledProfit = roundCurrency(completedBilledProfit + profit.billedProfit);
    completedRealizedProfit = roundCurrency(completedRealizedProfit + profit.realizedProfit);
  }

  const statusMap = new Map(statusCountsAgg.map((s) => [s._id, s.count]));
  const totalPages = Math.max(1, Math.ceil(totalItems / query.limit));

  return {
    items: items.map((item) => serializeWorkFinancials(item, itemProfitMap.get(item._id.toString()))),
    pagination: {
      page: query.page,
      limit: query.limit,
      totalItems,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPrevPage: query.page > 1,
    },
    summary: {
      all: Array.from(statusMap.values()).reduce((sum, n) => sum + n, 0),
      new: (statusMap.get('new') ?? 0) + (statusMap.get('pending') ?? 0),
      assigned: statusMap.get('assigned') ?? 0,
      in_progress: statusMap.get('in_progress') ?? 0,
      completed: statusMap.get('completed') ?? 0,
      cancelled: statusMap.get('cancelled') ?? 0,
      pendingPaymentsCount,
      completedProfitSummary: {
        completedCount: completedWorksAll.length,
        totalBilled: completedBilled,
        totalReceived: completedReceived,
        totalDirectCost: completedDirectCost,
        totalBilledProfit: completedBilledProfit,
        totalRealizedProfit: completedRealizedProfit,
      },
    },
  };
}

export async function getWorkById(id: string) {
  const work = await Work.findById(id)
    .populate('customerId', 'customerId name phone alternatePhone email address location')
    .populate('assignedEmployeeIds', 'employeeCode name phone role salaryType')
    .populate('assignmentHistory.employeeId', 'employeeCode name phone role')
    .populate('createdBy', 'name email')
    .lean();

  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  const [payments, profitMap] = await Promise.all([
    Income.find({ workId: work._id })
      .sort({ paymentDate: -1, createdAt: -1 })
      .select('receiptNumber amount signedAmount entryType paymentDate paymentMethod category transactionReference notes createdAt')
      .lean(),
    computeWorkProfitMap([work]),
  ]);

  return {
    work: serializeWorkFinancials(work, profitMap.get(work._id.toString())),
    payments: payments.map((p) => ({
      ...p,
      _id: p._id.toString(),
    })),
  };
}

export async function getWorkProfitDetails(id: string) {
  const work = await Work.findById(id)
    .populate('customerId', 'customerId name phone')
    .populate('assignedEmployeeIds', 'employeeCode name role salaryType baseSalary monthlySalary dailyWage')
    .lean();

  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  const profitMap = await computeWorkProfitMap([work]);
  const profit = profitMap.get(work._id.toString())!;

  return {
    workId: work._id.toString(),
    workNumber: work.workNumber,
    title: work.title,
    status: work.status,
    paymentStatus: work.paymentStatus,
    workingDays: work.workingDays ?? 0,
    profit,
  };
}

export async function updateWork(id: string, input: UpdateWorkInput) {
  const work = await Work.findById(id);
  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  if (input.customerId && input.customerId !== work.customerId.toString()) {
    await validateCustomerReference(input.customerId);
    work.customerId = new Types.ObjectId(input.customerId);
  }

  if (input.assignedEmployeeIds !== undefined) {
    const nextIds = await validateEmployeeReferences(input.assignedEmployeeIds);
    work.assignedEmployeeIds = nextIds;
    work.assignmentHistory = syncAssignmentHistory(work.assignmentHistory ?? [], nextIds);
  }

  if (input.title !== undefined) work.title = input.title;
  if ('description' in input) work.description = input.description;
  if (input.serviceType !== undefined) work.serviceType = input.serviceType;
  if (input.locationAddress !== undefined) work.locationAddress = input.locationAddress;
  if (input.priority !== undefined) work.priority = input.priority;
  if (input.status !== undefined) work.status = input.status;
  if ('scheduledDate' in input) work.scheduledDate = input.scheduledDate;
  if ('actualStartDate' in input) work.actualStartDate = input.actualStartDate;
  if ('completedDate' in input) work.completedDate = input.completedDate;
  if (input.workingDays !== undefined) work.workingDays = input.workingDays;

  if (input.materials !== undefined) {
    work.materials = input.materials.map((m) => ({
      name: m.name,
      quantity: m.quantity,
      unitCost: roundCurrency(m.unitCost),
      totalCost: roundCurrency(m.quantity * m.unitCost),
      customerCharge: roundCurrency(m.customerCharge),
    }));
  }

  if (input.materialCost !== undefined) work.materialCost = input.materialCost;
  if (input.materialCustomerCharge !== undefined) {
    work.materialCustomerCharge = input.materialCustomerCharge;
  }
  if (input.laborCharge !== undefined) work.laborCharge = input.laborCharge;
  if (input.otherCharges !== undefined) work.otherCharges = input.otherCharges;
  if (input.discount !== undefined) work.discount = input.discount;
  if ('notes' in input) work.notes = input.notes;

  await work.save();
  return getWorkById(work._id.toString());
}

export async function updateWorkStatus(id: string, input: UpdateWorkStatusInput) {
  const work = await Work.findById(id);
  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  work.status = input.status;
  if (input.actualStartDate !== undefined) {
    work.actualStartDate = input.actualStartDate;
  } else if (input.status === 'in_progress' && !work.actualStartDate) {
    work.actualStartDate = new Date();
  }

  if (input.completedDate !== undefined) {
    work.completedDate = input.completedDate;
  } else if (input.status === 'completed' && !work.completedDate) {
    work.completedDate = new Date();
  }

  if (input.workingDays !== undefined) {
    work.workingDays = input.workingDays;
  }

  if (input.notes !== undefined) {
    work.notes = input.notes;
  }

  await work.save();
  return getWorkById(work._id.toString());
}

export async function assignWorkEmployees(id: string, input: AssignWorkEmployeesInput) {
  const work = await Work.findById(id);
  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  const nextIds = await validateEmployeeReferences(input.employeeIds);
  work.assignedEmployeeIds = nextIds;
  work.assignmentHistory = syncAssignmentHistory(
    work.assignmentHistory ?? [],
    nextIds,
    input.notes
  );

  if ((work.status === 'new' || work.status === 'pending') && nextIds.length > 0) {
    work.status = 'assigned';
  }

  await work.save();
  return getWorkById(work._id.toString());
}

export async function deleteWork(id: string, force = false) {
  const work = await Work.findById(id);
  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  const [paymentCount, linkedExpenseCount] = await Promise.all([
    Income.countDocuments({ workId: work._id }),
    Expense.countDocuments({ workId: work._id }),
  ]);

  if (!force && (work.paidAmount > 0 || paymentCount > 0 || linkedExpenseCount > 0)) {
    throw new AppError(
      `Repair work ${work.workNumber} has ${paymentCount} customer payment(s) and ${linkedExpenseCount} linked expense(s). Confirm Force Delete to permanently delete this work & its linked customer payments (linked expenses will remain as unlinked business expenses).`,
      409
    );
  }

  await runWithOptionalTransaction(async (session) => {
    if (paymentCount > 0) {
      await Income.deleteMany({ workId: work._id }, { session: session ?? undefined });
    }
    if (linkedExpenseCount > 0) {
      await Expense.updateMany(
        { workId: work._id },
        { $unset: { workId: '' } },
        { session: session ?? undefined }
      );
    }
    await Work.deleteOne({ _id: work._id }, { session: session ?? undefined });
  });

  return {
    id: work._id.toString(),
    workNumber: work.workNumber,
    deletedPaymentsCount: paymentCount,
    unlinkedExpensesCount: linkedExpenseCount,
  };
}

export async function quickCompleteWork(input: QuickCompleteWorkInput, adminId: string) {
  await ensureDefaultExpenseCategories();

  const adminObjId = new Types.ObjectId(adminId);
  const receivedAmount = roundCurrency(input.receivedAmount);
  const totalBillAmount = roundCurrency(
    input.totalBillAmount !== undefined ? input.totalBillAmount : receivedAmount
  );
  const expenseAmount = roundCurrency(input.expenseAmount ?? 0);
  const effectiveDate = input.workDate ?? new Date();

  let createdCustomerId: Types.ObjectId | null = null;
  let createdWorkId: Types.ObjectId | null = null;
  let createdIncomeId: Types.ObjectId | null = null;
  let createdExpenseId: Types.ObjectId | null = null;

  try {
    const result = await runWithOptionalTransaction(async (session) => {
      let customerDoc = null;
      if (input.customerId) {
        customerDoc = await Customer.findById(input.customerId).session(session);
        if (!customerDoc || customerDoc.isArchived) {
          throw new AppError('Selected customer not found or archived', 404);
        }
      } else if (input.newCustomer) {
        const normalized = normalizePhoneDigits(input.newCustomer.phone);
        customerDoc = await Customer.findOne({
          normalizedPhone: normalized,
          isArchived: { $ne: true },
        }).session(session);

        if (!customerDoc) {
          const [createdCust] = await Customer.create(
            [
              {
                name: input.newCustomer.name.trim(),
                phone: input.newCustomer.phone.trim(),
                address: input.place.trim(),
                location: input.place.trim(),
                registrationDate: effectiveDate,
                createdBy: adminObjId,
              },
            ],
            { session: session ?? undefined }
          );
          customerDoc = createdCust;
          createdCustomerId = createdCust._id;
        }
      }

      if (!customerDoc) {
        throw new AppError('Customer details could not be resolved', 400);
      }

      const [createdWork] = await Work.create(
        [
          {
            customerId: customerDoc._id,
            title: input.title.trim(),
            description: input.notes?.trim() || input.title.trim(),
            serviceType: 'other',
            locationAddress: input.place.trim(),
            status: 'completed',
            priority: 'medium',
            registrationDate: effectiveDate,
            actualStartDate: effectiveDate,
            completedDate: effectiveDate,
            workingDays: 1,
            materials: [],
            materialCost: 0,
            materialCustomerCharge: 0,
            laborCharge: totalBillAmount,
            otherCharges: 0,
            discount: 0,
            paidAmount: receivedAmount,
            notes: input.notes?.trim() || undefined,
            createdBy: adminObjId,
          },
        ],
        { session: session ?? undefined }
      );
      createdWorkId = createdWork._id;

      let createdIncome = null;
      if (receivedAmount > 0) {
        const [incDoc] = await Income.create(
          [
            {
              customerId: customerDoc._id,
              workId: createdWork._id,
              entryType: 'payment',
              status: 'completed',
              amount: receivedAmount,
              signedAmount: receivedAmount,
              refundedAmount: 0,
              paymentDate: effectiveDate,
              paymentMethod: input.paymentMethod,
              category: 'service_payment',
              transactionReference: input.transactionReference?.trim() || undefined,
              workTotalBillSnapshot: createdWork.totalAmount,
              previousPaymentsSnapshot: 0,
              remainingBalanceSnapshot: roundCurrency(
                Math.max(0, createdWork.totalAmount - receivedAmount)
              ),
              notes: input.notes?.trim() || `Received for ${createdWork.workNumber}`,
              recordedBy: adminObjId,
              auditHistory: [
                {
                  action: 'created',
                  newAmount: receivedAmount,
                  newMethod: input.paymentMethod,
                  reason: 'Recorded via Quick Client Work completion',
                  performedBy: adminObjId,
                  performedAt: new Date(),
                },
              ],
            },
          ],
          { session: session ?? undefined }
        );
        createdIncome = incDoc;
        createdIncomeId = incDoc._id;
      }

      let createdExpense = null;
      if (expenseAmount > 0) {
        const catSlug = input.expenseCategory.trim().toLowerCase() || 'other_expenses';
        const catDoc = await ExpenseCategoryModel.findOne({ slug: catSlug }).session(session).lean();

        const desc =
          input.expenseDescription?.trim() || `Expense for ${createdWork.workNumber} (${input.title.trim()})`;

        const [expDoc] = await Expense.create(
          [
            {
              title: desc.slice(0, 240),
              description: desc,
              category: catDoc?.slug ?? catSlug,
              categoryId: catDoc?._id,
              categoryName: catDoc?.name,
              amount: expenseAmount,
              expenseDate: effectiveDate,
              paymentMethod: input.expensePaymentMethod,
              vendorName: input.place.trim(),
              workId: createdWork._id,
              isSalaryPayment: false,
              notes: input.notes?.trim() || undefined,
              recordedBy: adminObjId,
              auditHistory: [
                {
                  action: 'created',
                  newAmount: expenseAmount,
                  newCategory: catDoc?.slug ?? catSlug,
                  reason: 'Logged via Quick Client Work completion',
                  performedBy: adminObjId,
                  performedAt: new Date(),
                },
              ],
            },
          ],
          { session: session ?? undefined }
        );
        createdExpense = expDoc;
        createdExpenseId = expDoc._id;
      }

      return {
        customer: customerDoc,
        work: createdWork,
        income: createdIncome,
        expense: createdExpense,
      };
    });

    const details = await getWorkById(result.work._id.toString());
    return {
      work: details.work,
      customer: result.customer.toObject(),
      income: result.income?.toObject() ?? null,
      expense: result.expense?.toObject() ?? null,
    };
  } catch (error) {
    // Manual rollback compensation on standalone MongoDB
    if (createdExpenseId) await Expense.deleteOne({ _id: createdExpenseId }).catch(() => undefined);
    if (createdIncomeId) await Income.deleteOne({ _id: createdIncomeId }).catch(() => undefined);
    if (createdWorkId) await Work.deleteOne({ _id: createdWorkId }).catch(() => undefined);
    if (createdCustomerId) await Customer.deleteOne({ _id: createdCustomerId }).catch(() => undefined);
    throw error;
  }
}
