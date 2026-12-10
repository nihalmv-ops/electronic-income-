import mongoose, { Types } from 'mongoose';
import { runWithOptionalTransaction } from '../config/database';
import {
  Expense,
  ExpenseCategoryModel,
  SalaryPayment,
  Work,
  ensureDefaultExpenseCategories,
  slugifyCategoryName,
} from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import {
  deleteReceiptFileIfExists,
  resolveReceiptFilePath,
  validateAndSaveReceiptFile,
} from '../utils/receiptStorage';
import type {
  CreateExpenseCategoryInput,
  CreateExpenseInput,
  ExpenseReportQuery,
  ListCategoriesQuery,
  ListExpensesQuery,
  UpdateExpenseCategoryInput,
  UpdateExpenseInput,
} from '../validations/expense.validation';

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

const MATERIAL_CATEGORY_SLUGS = new Set(['electrical_materials', 'materials']);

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
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

async function resolveExpenseCategory(categoryInput: string) {
  await ensureDefaultExpenseCategories();

  const trimmed = categoryInput.trim();
  const normalizedSlug = trimmed.toLowerCase();

  let cat = await ExpenseCategoryModel.findOne({
    $or: [
      ...(mongoose.Types.ObjectId.isValid(trimmed) ? [{ _id: trimmed }] : []),
      { slug: normalizedSlug },
      { name: { $regex: `^${escapeRegex(trimmed)}$`, $options: 'i' } },
    ],
  }).lean();

  // Map legacy shorthand slugs if passed
  const legacyMap: Record<string, string> = {
    materials: 'electrical_materials',
    transport: 'petrol_and_transportation',
    tools: 'tools_and_equipment',
    rent: 'shop_rent',
    utilities: 'electricity_bills',
    other: 'other_expenses',
  };
  if (!cat && legacyMap[normalizedSlug]) {
    cat = await ExpenseCategoryModel.findOne({ slug: legacyMap[normalizedSlug] }).lean();
  }

  if (!cat) {
    throw new AppError(`Expense category "${categoryInput}" was not found`, 400);
  }
  if (!cat.isActive) {
    throw new AppError(`Expense category "${cat.name}" is inactive`, 400);
  }

  return cat;
}

export async function listExpenseCategories(query: ListCategoriesQuery) {
  await ensureDefaultExpenseCategories();
  const filter = query.includeInactive ? {} : { isActive: true };
  const items = await ExpenseCategoryModel.find(filter)
    .sort({ isDefault: -1, name: 1 })
    .lean();

  return items.map((c) => ({
    ...c,
    _id: c._id.toString(),
  }));
}

export async function createExpenseCategory(input: CreateExpenseCategoryInput, adminId: string) {
  await ensureDefaultExpenseCategories();
  const slug = slugifyCategoryName(input.name);
  if (!slug) {
    throw new AppError('Category name must include alphanumeric characters', 400);
  }

  const existing = await ExpenseCategoryModel.findOne({
    $or: [{ slug }, { name: { $regex: `^${escapeRegex(input.name)}$`, $options: 'i' } }],
  }).lean();

  if (existing) {
    throw new AppError(`Category "${existing.name}" already exists`, 409);
  }

  const created = await ExpenseCategoryModel.create({
    slug,
    name: input.name,
    description: input.description,
    isDefault: false,
    isActive: true,
    createdBy: new Types.ObjectId(adminId),
  });

  return created;
}

export async function updateExpenseCategory(
  categoryId: string,
  input: UpdateExpenseCategoryInput
) {
  await ensureDefaultExpenseCategories();
  const category = await ExpenseCategoryModel.findById(categoryId);
  if (!category) {
    throw new AppError('Expense category not found', 404);
  }

  if (input.name !== undefined && input.name !== category.name) {
    const duplicate = await ExpenseCategoryModel.findOne({
      _id: { $ne: category._id },
      name: { $regex: `^${escapeRegex(input.name)}$`, $options: 'i' },
    }).lean();
    if (duplicate) {
      throw new AppError(`Category "${duplicate.name}" already exists`, 409);
    }
    category.name = input.name;
  }

  if ('description' in input) {
    category.description = input.description;
  }
  if (input.isActive !== undefined) {
    category.isActive = input.isActive;
  }

  await category.save();

  // Keep denormalized categoryName synchronized on active/archived expenses
  if (input.name !== undefined) {
    await Expense.updateMany(
      { categoryId: category._id },
      { $set: { categoryName: category.name } }
    );
  }

  return category;
}

async function sumActiveExpenses(match: Record<string, unknown>): Promise<number> {
  const result = await Expense.aggregate<{ total: number }>([
    { $match: { isArchived: { $ne: true }, ...match } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  return roundCurrency(result[0]?.total ?? 0);
}

export async function getExpenseSummary(requestedYear?: number) {
  await ensureDefaultExpenseCategories();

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
    todayExpenses,
    weeklyExpenses,
    monthlyExpenses,
    yearlyExpenses,
    totalExpenses,
    totalCount,
    categoryTotalsAgg,
    recentExpenses,
    categories,
  ] = await Promise.all([
    sumActiveExpenses({ expenseDate: { $gte: todayStart, $lt: todayEnd } }),
    sumActiveExpenses({ expenseDate: { $gte: weekStart, $lt: weekEnd } }),
    sumActiveExpenses({ expenseDate: { $gte: monthStart, $lt: monthEnd } }),
    sumActiveExpenses({ expenseDate: { $gte: yearStart, $lt: yearEnd } }),
    sumActiveExpenses({}),
    Expense.countDocuments({ isArchived: { $ne: true } }),
    Expense.aggregate<{ _id: string; name: string; total: number; count: number }>([
      { $match: { isArchived: { $ne: true } } },
      {
        $group: {
          _id: '$category',
          name: { $first: '$categoryName' },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]),
    Expense.find({ isArchived: { $ne: true } })
      .sort({ expenseDate: -1, createdAt: -1 })
      .limit(5)
      .populate('workId', 'workNumber title')
      .lean(),
    ExpenseCategoryModel.find({ isActive: true }).sort({ isDefault: -1, name: 1 }).lean(),
  ]);

  return {
    selectedYear,
    todayExpenses,
    weeklyExpenses,
    monthlyExpenses,
    yearlyExpenses,
    totalExpenses,
    totalCount,
    categoriesBreakdown: categoryTotalsAgg.map((c) => ({
      category: c._id,
      name: c.name || c._id,
      total: roundCurrency(c.total),
      count: c.count,
    })),
    categories: categories.map((c) => ({ ...c, _id: c._id.toString() })),
    recentExpenses: recentExpenses.map((e) => ({
      ...e,
      _id: e._id.toString(),
    })),
  };
}

export async function createExpense(
  input: CreateExpenseInput,
  adminId: string,
  uploadedFile?: Express.Multer.File,
  headerIdempotencyKey?: string
) {
  const effectiveIdempotencyKey =
    input.idempotencyKey || headerIdempotencyKey?.trim() || undefined;

  if (effectiveIdempotencyKey) {
    const dupIdem = await Expense.findOne({ idempotencyKey: effectiveIdempotencyKey }).lean();
    if (dupIdem) {
      throw new AppError(
        `Duplicate expense submission blocked (already recorded as ${dupIdem.expenseId})`,
        409
      );
    }
  }

  const categoryDoc = await resolveExpenseCategory(input.category);

  let workDoc = null;
  let materialAccountingWarning: string | undefined;

  if (input.workId) {
    workDoc = await Work.findById(input.workId).lean();
    if (!workDoc) {
      throw new AppError('Linked repair work not found', 404);
    }

    if (MATERIAL_CATEGORY_SLUGS.has(categoryDoc.slug) && workDoc.materialCost > 0) {
      materialAccountingWarning = `Work ${workDoc.workNumber} already records estimated internal material cost (${workDoc.materialCost}). Job-level expense summaries use actual linked material receipts in place of estimated material cost to prevent double-counting.`;
    }
  }

  const effectiveDate = input.expenseDate ?? new Date();

  // Prevent accidental duplicate submissions on same day/amount/category/vendor or work
  if (!input.confirmDuplicate) {
    const dayStart = new Date(
      effectiveDate.getFullYear(),
      effectiveDate.getMonth(),
      effectiveDate.getDate(),
      0,
      0,
      0,
      0
    );
    const dayEnd = new Date(
      effectiveDate.getFullYear(),
      effectiveDate.getMonth(),
      effectiveDate.getDate() + 1,
      0,
      0,
      0,
      0
    );

    const dupCheckFilter: Record<string, unknown> = {
      isArchived: { $ne: true },
      category: categoryDoc.slug,
      amount: roundCurrency(input.amount),
      expenseDate: { $gte: dayStart, $lt: dayEnd },
    };
    if (input.workId) {
      dupCheckFilter.workId = new Types.ObjectId(input.workId);
    } else if (input.vendorName) {
      dupCheckFilter.vendorName = input.vendorName;
    } else {
      dupCheckFilter.description = input.description;
    }

    const existingSimilar = await Expense.findOne(dupCheckFilter).lean();
    if (existingSimilar) {
      throw new AppError(
        `A matching expense (${existingSimilar.expenseId} - ${existingSimilar.description}) was already recorded for this date and amount. Confirm duplicate submission if intentional.`,
        409
      );
    }
  }

  const receiptAttachment = uploadedFile
    ? await validateAndSaveReceiptFile(uploadedFile)
    : undefined;

  try {
    const now = new Date();
    const expense = await Expense.create({
      title: input.title || input.description.slice(0, 240),
      description: input.description,
      category: categoryDoc.slug,
      categoryId: categoryDoc._id,
      categoryName: categoryDoc.name,
      amount: input.amount,
      expenseDate: effectiveDate,
      paymentMethod: input.paymentMethod,
      vendorName: input.vendorName,
      workId: input.workId ? new Types.ObjectId(input.workId) : undefined,
      receiptReference: input.receiptReference,
      receiptAttachment,
      idempotencyKey: effectiveIdempotencyKey,
      isArchived: false,
      notes: input.notes,
      recordedBy: new Types.ObjectId(adminId),
      auditHistory: [
        {
          action: 'created',
          newAmount: roundCurrency(input.amount),
          newCategory: categoryDoc.name,
          reason: 'Initial expense recorded',
          performedBy: new Types.ObjectId(adminId),
          performedAt: now,
        },
      ],
    });

    const populated = await getExpenseById(expense._id.toString());
    return {
      ...populated,
      ...(materialAccountingWarning ? { materialAccountingWarning } : {}),
    };
  } catch (error) {
    if (receiptAttachment) {
      await deleteReceiptFileIfExists(receiptAttachment.fileName);
    }
    throw error;
  }
}

export async function listExpenses(query: ListExpensesQuery) {
  const filter: Record<string, unknown> = {};

  if (query.status === 'active') {
    filter.isArchived = { $ne: true };
  } else if (query.status === 'archived') {
    filter.isArchived = true;
  }

  if (query.category && query.category !== 'all') {
    filter.category = query.category.toLowerCase();
  }
  if (query.paymentMethod !== 'all') {
    filter.paymentMethod = query.paymentMethod;
  }
  if (query.workId) {
    filter.workId = new mongoose.Types.ObjectId(query.workId);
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
    filter.expenseDate = range;
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const matchingWorks = await Work.find({
      $or: [
        { workNumber: { $regex: escaped, $options: 'i' } },
        { title: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();

    const orFilters: Record<string, unknown>[] = [
      { expenseId: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { title: { $regex: escaped, $options: 'i' } },
      { vendorName: { $regex: escaped, $options: 'i' } },
      { categoryName: { $regex: escaped, $options: 'i' } },
      { receiptReference: { $regex: escaped, $options: 'i' } },
    ];
    if (matchingWorks.length > 0) {
      orFilters.push({ workId: { $in: matchingWorks.map((w) => w._id) } });
    }
    filter.$or = orFilters;
  }

  const skip = (query.page - 1) * query.limit;

  const [items, totalItems, activeCount, archivedCount] = await Promise.all([
    Expense.find(filter)
      .sort({ expenseDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('workId', 'workNumber title status')
      .lean(),
    Expense.countDocuments(filter),
    Expense.countDocuments({ isArchived: { $ne: true } }),
    Expense.countDocuments({ isArchived: true }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / query.limit));

  return {
    items: items.map((e) => ({
      ...e,
      _id: e._id.toString(),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      totalItems,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPrevPage: query.page > 1,
    },
    counts: {
      active: activeCount,
      archived: archivedCount,
      all: activeCount + archivedCount,
    },
  };
}

export async function getExpenseById(id: string) {
  const expense = await Expense.findById(id)
    .populate('workId', 'workNumber title locationAddress materialCost totalAmount status')
    .populate('recordedBy', 'name email')
    .populate('auditHistory.performedBy', 'name email')
    .lean();

  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }

  return {
    expense: {
      ...expense,
      _id: expense._id.toString(),
    },
  };
}

export async function updateExpense(
  id: string,
  input: UpdateExpenseInput,
  adminId: string,
  uploadedFile?: Express.Multer.File
) {
  const expense = await Expense.findById(id);
  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }

  const previousAmount = expense.amount;
  const previousCategory = expense.categoryName || expense.category;

  if (input.category !== undefined) {
    const catDoc = await resolveExpenseCategory(input.category);
    expense.category = catDoc.slug;
    expense.categoryId = catDoc._id;
    expense.categoryName = catDoc.name;
  }

  if (input.description !== undefined) {
    expense.description = input.description;
    expense.title = input.title ?? input.description.slice(0, 240);
  } else if (input.title !== undefined) {
    expense.title = input.title;
  }

  if (input.amount !== undefined) expense.amount = input.amount;
  if (input.expenseDate !== undefined) expense.expenseDate = input.expenseDate;
  if (input.paymentMethod !== undefined) expense.paymentMethod = input.paymentMethod;
  if ('vendorName' in input) expense.vendorName = input.vendorName;
  if ('receiptReference' in input) expense.receiptReference = input.receiptReference;
  if ('notes' in input) expense.notes = input.notes;

  if ('workId' in input) {
    if (input.workId === null) {
      expense.workId = undefined;
    } else if (input.workId) {
      const workExists = await Work.exists({ _id: input.workId });
      if (!workExists) {
        throw new AppError('Linked repair work not found', 404);
      }
      expense.workId = new Types.ObjectId(input.workId);
    }
  }

  const now = new Date();
  let oldFileToDelete: string | undefined;

  if (uploadedFile) {
    const savedAttachment = await validateAndSaveReceiptFile(uploadedFile);
    oldFileToDelete = expense.receiptAttachment?.fileName;
    expense.receiptAttachment = savedAttachment;
    expense.auditHistory.push({
      action: 'receipt_uploaded',
      reason: `Uploaded receipt: ${savedAttachment.originalName}`,
      performedBy: new Types.ObjectId(adminId),
      performedAt: now,
    });
  } else if (input.removeReceipt && expense.receiptAttachment) {
    oldFileToDelete = expense.receiptAttachment.fileName;
    expense.receiptAttachment = undefined;
    expense.auditHistory.push({
      action: 'receipt_removed',
      reason: input.reason || 'Receipt attachment removed',
      performedBy: new Types.ObjectId(adminId),
      performedAt: now,
    });
  }

  expense.auditHistory.push({
    action: 'updated',
    previousAmount,
    newAmount: expense.amount,
    previousCategory,
    newCategory: expense.categoryName || expense.category,
    reason: input.reason || 'Expense details updated',
    performedBy: new Types.ObjectId(adminId),
    performedAt: now,
  });

  await expense.save();

  if (oldFileToDelete) {
    await deleteReceiptFileIfExists(oldFileToDelete);
  }

  return getExpenseById(id);
}

export async function uploadExpenseReceipt(
  id: string,
  file: Express.Multer.File,
  adminId: string
) {
  const expense = await Expense.findById(id);
  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }

  const savedAttachment = await validateAndSaveReceiptFile(file);
  const oldFileName = expense.receiptAttachment?.fileName;

  expense.receiptAttachment = savedAttachment;
  expense.auditHistory.push({
    action: 'receipt_uploaded',
    reason: `Uploaded receipt: ${savedAttachment.originalName}`,
    performedBy: new Types.ObjectId(adminId),
    performedAt: new Date(),
  });

  await expense.save();
  if (oldFileName) {
    await deleteReceiptFileIfExists(oldFileName);
  }

  return getExpenseById(id);
}

export async function getExpenseReceiptFile(id: string) {
  const expense = await Expense.findById(id).select('expenseId receiptAttachment').lean();
  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }
  if (!expense.receiptAttachment?.fileName) {
    throw new AppError('No receipt file attached to this expense', 404);
  }

  const filePath = await resolveReceiptFilePath(expense.receiptAttachment.fileName);
  return {
    filePath,
    attachment: expense.receiptAttachment,
    expenseId: expense.expenseId,
  };
}

export async function archiveExpense(id: string, adminId: string, reason?: string) {
  const expense = await Expense.findById(id);
  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }

  if (!expense.isArchived) {
    expense.isArchived = true;
    expense.archivedAt = new Date();
    expense.auditHistory.push({
      action: 'archived',
      previousAmount: expense.amount,
      reason: reason || 'Expense archived (excluded from active reports)',
      performedBy: new Types.ObjectId(adminId),
      performedAt: new Date(),
    });
    await expense.save();
  }

  return getExpenseById(id);
}

export async function restoreExpense(id: string, adminId: string) {
  const expense = await Expense.findById(id);
  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }

  if (expense.isArchived) {
    expense.isArchived = false;
    expense.archivedAt = undefined;
    expense.auditHistory.push({
      action: 'restored',
      newAmount: expense.amount,
      reason: 'Expense restored to active records',
      performedBy: new Types.ObjectId(adminId),
      performedAt: new Date(),
    });
    await expense.save();
  }

  return getExpenseById(id);
}

export async function getWorkExpenseSummary(workId: string) {
  const work = await Work.findById(workId)
    .populate('customerId', 'customerId name phone')
    .select('workNumber title status materialCost materialCustomerCharge laborCharge otherCharges totalAmount paidAmount')
    .lean();

  if (!work) {
    throw new AppError('Repair work not found', 404);
  }

  const linkedExpenses = await Expense.find({
    workId: work._id,
    isArchived: { $ne: true },
  })
    .sort({ expenseDate: -1, createdAt: -1 })
    .lean();

  let linkedMaterialExpenses = 0;
  let linkedOtherExpenses = 0;

  for (const exp of linkedExpenses) {
    if (MATERIAL_CATEGORY_SLUGS.has(exp.category)) {
      linkedMaterialExpenses = roundCurrency(linkedMaterialExpenses + exp.amount);
    } else {
      linkedOtherExpenses = roundCurrency(linkedOtherExpenses + exp.amount);
    }
  }

  const totalLinkedExpenses = roundCurrency(linkedMaterialExpenses + linkedOtherExpenses);
  const usesActualReceiptsForMaterials = linkedMaterialExpenses > 0;
  const effectiveMaterialCost = usesActualReceiptsForMaterials
    ? linkedMaterialExpenses
    : roundCurrency(work.materialCost ?? 0);

  // Reconciled job cost prevents double-counting Work.materialCost AND linked material purchase receipts
  const netJobExpenseCost = roundCurrency(effectiveMaterialCost + linkedOtherExpenses);
  const estimatedGrossMargin = roundCurrency(work.totalAmount - netJobExpenseCost);

  return {
    work: {
      ...work,
      _id: work._id.toString(),
    },
    summary: {
      workEstimatedMaterialCost: roundCurrency(work.materialCost ?? 0),
      linkedMaterialExpenses,
      linkedOtherExpenses,
      totalLinkedExpenses,
      effectiveMaterialCost,
      netJobExpenseCost,
      estimatedGrossMargin,
      doubleCountingPrevented: usesActualReceiptsForMaterials && (work.materialCost ?? 0) > 0,
    },
    items: linkedExpenses.map((e) => ({
      ...e,
      _id: e._id.toString(),
    })),
  };
}

export async function getExpenseReport(query: ExpenseReportQuery) {
  const now = new Date();
  const selectedYear = query.year ?? now.getFullYear();
  const tzOffset = getLocalUtcOffsetString(now);

  const match: Record<string, unknown> = {
    isArchived: { $ne: true },
  };
  if (query.paymentMethod !== 'all') {
    match.paymentMethod = query.paymentMethod;
  }
  if (query.category && query.category !== 'all') {
    match.category = query.category.toLowerCase();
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
    rangeStart = query.dateFrom
      ? parseDateBoundary(query.dateFrom, false)
      : new Date(selectedYear, 0, 1, 0, 0, 0, 0);
    rangeEnd = query.dateTo
      ? parseDateBoundary(query.dateTo, /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo))
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  }

  match.expenseDate = { $gte: rangeStart, $lt: rangeEnd };

  const groupIdExpr =
    query.type === 'category'
      ? '$category'
      : query.type === 'yearly'
        ? { $year: { date: '$expenseDate', timezone: tzOffset } }
        : query.type === 'monthly'
          ? { $month: { date: '$expenseDate', timezone: tzOffset } }
          : query.type === 'weekly'
            ? { $dateToString: { format: '%G-W%V', date: '$expenseDate', timezone: tzOffset } }
            : { $dateToString: { format: '%Y-%m-%d', date: '$expenseDate', timezone: tzOffset } };

  const [groupedRows, totalsAgg] = await Promise.all([
    Expense.aggregate<{
      _id: string | number;
      categoryName?: string;
      count: number;
      totalAmount: number;
      cash: number;
      upi: number;
      bankTransfer: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: groupIdExpr,
          categoryName: { $first: '$categoryName' },
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          cash: {
            $sum: { $cond: [{ $eq: ['$paymentMethod', 'cash'] }, '$amount', 0] },
          },
          upi: {
            $sum: { $cond: [{ $eq: ['$paymentMethod', 'upi'] }, '$amount', 0] },
          },
          bankTransfer: {
            $sum: { $cond: [{ $eq: ['$paymentMethod', 'bank_transfer'] }, '$amount', 0] },
          },
        },
      },
      { $sort: query.type === 'category' ? { totalAmount: -1 } : { _id: 1 } },
    ]),
    Expense.aggregate<{
      totalTransactions: number;
      totalAmount: number;
      cashTotal: number;
      upiTotal: number;
      bankTransferTotal: number;
    }>([
      { $match: match },
      {
        $group: {
          _id: null,
          totalTransactions: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          cashTotal: {
            $sum: { $cond: [{ $eq: ['$paymentMethod', 'cash'] }, '$amount', 0] },
          },
          upiTotal: {
            $sum: { $cond: [{ $eq: ['$paymentMethod', 'upi'] }, '$amount', 0] },
          },
          bankTransferTotal: {
            $sum: { $cond: [{ $eq: ['$paymentMethod', 'bank_transfer'] }, '$amount', 0] },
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
        totalAmount: roundCurrency(entry?.totalAmount ?? 0),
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
        totalAmount: roundCurrency(entry?.totalAmount ?? 0),
        cash: roundCurrency(entry?.cash ?? 0),
        upi: roundCurrency(entry?.upi ?? 0),
        bankTransfer: roundCurrency(entry?.bankTransfer ?? 0),
      };
    });
  } else {
    rows = groupedRows.map((entry) => ({
      period: String(entry._id),
      label:
        query.type === 'category'
          ? entry.categoryName || String(entry._id)
          : String(entry._id),
      count: entry.count,
      totalAmount: roundCurrency(entry.totalAmount),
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
      totalAmount: roundCurrency(rawTotals?.totalAmount ?? 0),
      cashTotal: roundCurrency(rawTotals?.cashTotal ?? 0),
      upiTotal: roundCurrency(rawTotals?.upiTotal ?? 0),
      bankTransferTotal: roundCurrency(rawTotals?.bankTransferTotal ?? 0),
    },
  };
}

export async function permanentlyDeleteExpense(id: string, force = false) {
  const expense = await Expense.findById(id).lean();
  if (!expense) {
    throw new AppError('Expense record not found', 404);
  }

  if (!force && (expense.isSalaryPayment || expense.salaryPaymentId || expense.workId)) {
    const linkDesc = expense.salaryPaymentId
      ? 'an active Salary Payment voucher'
      : 'a Repair Work';
    throw new AppError(
      `Expense ${expense.expenseId} is linked to ${linkDesc}. Confirm Force Delete to remove this expense entry permanently.`,
      409
    );
  }

  await runWithOptionalTransaction(async (session) => {
    if (expense.salaryPaymentId) {
      await SalaryPayment.updateOne(
        { _id: expense.salaryPaymentId },
        { $unset: { linkedExpenseId: '' } },
        { session: session ?? undefined }
      );
    }
    await Expense.deleteOne({ _id: expense._id }, { session: session ?? undefined });
  });

  if (expense.receiptAttachment?.fileName) {
    await deleteReceiptFileIfExists(expense.receiptAttachment.fileName).catch(() => undefined);
  }

  return {
    id,
    expenseId: expense.expenseId,
  };
}
