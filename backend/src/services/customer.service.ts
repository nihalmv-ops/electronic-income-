import mongoose, { type PipelineStage, Types } from 'mongoose';
import { runWithOptionalTransaction } from '../config/database';
import { Customer, Expense, Income, Work, normalizePhoneDigits } from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import type {
  CreateCustomerInput,
  CustomerHistoryQuery,
  ListCustomersQuery,
  UpdateCustomerInput,
} from '../validations/customer.validation';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface CustomerListItem {
  _id: string;
  customerId: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  address: string;
  location: string;
  notes?: string;
  registrationDate: Date;
  isActive: boolean;
  isArchived: boolean;
  archivedAt?: Date;
  totalWorks: number;
  totalBilled: number;
  totalPaid: number;
  pendingPayment: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

function buildPagination(page: number, limit: number, totalItems: number): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

export async function createCustomer(input: CreateCustomerInput, adminId: string) {
  const normalized = normalizePhoneDigits(input.phone);
  const existing = await Customer.findOne({ normalizedPhone: normalized }).lean();

  if (existing) {
    const statusLabel = existing.isArchived ? 'archived' : 'active';
    throw new AppError(
      `A ${statusLabel} customer (${existing.customerId} - ${existing.name}) is already registered with this phone number`,
      409
    );
  }

  const customer = await Customer.create({
    name: input.name,
    phone: input.phone,
    alternatePhone: input.alternatePhone,
    email: input.email,
    address: input.address,
    location: input.location,
    notes: input.notes,
    registrationDate: new Date(),
    isArchived: false,
    isActive: true,
    createdBy: new Types.ObjectId(adminId),
  });

  return customer;
}

export async function listCustomers(query: ListCustomersQuery): Promise<{
  items: CustomerListItem[];
  pagination: PaginationMeta;
  filters: {
    locations: string[];
    counts: {
      active: number;
      archived: number;
      all: number;
    };
    totals: {
      totalBilled: number;
      totalPaid: number;
      totalPending: number;
    };
  };
}> {
  const matchConditions: Record<string, unknown> = {};

  if (query.status === 'active') {
    matchConditions.isArchived = false;
  } else if (query.status === 'archived') {
    matchConditions.isArchived = true;
  }

  if (query.location) {
    matchConditions.location = { $regex: `^${escapeRegex(query.location)}$`, $options: 'i' };
  }

  if (query.search) {
    const escaped = escapeRegex(query.search);
    const digitsOnly = normalizePhoneDigits(query.search);
    const orFilters: Record<string, unknown>[] = [
      { name: { $regex: escaped, $options: 'i' } },
      { phone: { $regex: escaped, $options: 'i' } },
      { customerId: { $regex: escaped, $options: 'i' } },
      { location: { $regex: escaped, $options: 'i' } },
    ];
    if (digitsOnly.length >= 3) {
      orFilters.push({ normalizedPhone: { $regex: escapeRegex(digitsOnly) } });
    }
    matchConditions.$or = orFilters;
  }

  const pipeline: PipelineStage[] = [];
  if (Object.keys(matchConditions).length > 0) {
    pipeline.push({ $match: matchConditions });
  }

  pipeline.push(
    {
      $lookup: {
        from: 'works',
        let: { custId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$customerId', '$$custId'] } } },
          {
            $group: {
              _id: null,
              totalWorks: { $sum: 1 },
              totalBilled: {
                $sum: {
                  $cond: [{ $ne: ['$status', 'cancelled'] }, '$totalAmount', 0],
                },
              },
              totalPaid: {
                $sum: {
                  $cond: [{ $ne: ['$status', 'cancelled'] }, '$paidAmount', 0],
                },
              },
              pendingPayment: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ['$status', 'cancelled'] },
                        { $gt: ['$totalAmount', '$paidAmount'] },
                      ],
                    },
                    { $subtract: ['$totalAmount', '$paidAmount'] },
                    0,
                  ],
                },
              },
            },
          },
        ],
        as: 'workSummary',
      },
    },
    {
      $addFields: {
        totalWorks: { $ifNull: [{ $arrayElemAt: ['$workSummary.totalWorks', 0] }, 0] },
        totalBilled: {
          $round: [{ $ifNull: [{ $arrayElemAt: ['$workSummary.totalBilled', 0] }, 0] }, 2],
        },
        totalPaid: {
          $round: [{ $ifNull: [{ $arrayElemAt: ['$workSummary.totalPaid', 0] }, 0] }, 2],
        },
        pendingPayment: {
          $round: [
            { $ifNull: [{ $arrayElemAt: ['$workSummary.pendingPayment', 0] }, 0] },
            2,
          ],
        },
      },
    },
    {
      $project: {
        workSummary: 0,
        normalizedPhone: 0,
        __v: 0,
      },
    }
  );

  if (query.pendingOnly) {
    pipeline.push({ $match: { pendingPayment: { $gt: 0 } } });
  }

  const skip = (query.page - 1) * query.limit;

  pipeline.push({
    $facet: {
      items: [{ $sort: { createdAt: -1 } }, { $skip: skip }, { $limit: query.limit }],
      totalCount: [{ $count: 'count' }],
      financialTotals: [
        {
          $group: {
            _id: null,
            totalBilled: { $sum: '$totalBilled' },
            totalPaid: { $sum: '$totalPaid' },
            totalPending: { $sum: '$pendingPayment' },
          },
        },
      ],
    },
  });

  const [aggResult, rawLocations, activeCount, archivedCount] = await Promise.all([
    Customer.aggregate<{
      items: CustomerListItem[];
      totalCount: Array<{ count: number }>;
      financialTotals: Array<{ totalBilled: number; totalPaid: number; totalPending: number }>;
    }>(pipeline),
    Customer.distinct('location', { location: { $nin: ['', null] } }),
    Customer.countDocuments({ isArchived: false }),
    Customer.countDocuments({ isArchived: true }),
  ]);

  const facet = aggResult[0];
  const items = (facet?.items ?? []).map((item) => ({
    ...item,
    _id: item._id.toString(),
    totalBilled: roundCurrency(item.totalBilled ?? 0),
    totalPaid: roundCurrency(item.totalPaid ?? 0),
    pendingPayment: roundCurrency(item.pendingPayment ?? 0),
  }));
  const totalItems = facet?.totalCount[0]?.count ?? 0;
  const fin = facet?.financialTotals[0];

  const locations = rawLocations
    .map((loc) => String(loc).trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  return {
    items,
    pagination: buildPagination(query.page, query.limit, totalItems),
    filters: {
      locations,
      counts: {
        active: activeCount,
        archived: archivedCount,
        all: activeCount + archivedCount,
      },
      totals: {
        totalBilled: roundCurrency(fin?.totalBilled ?? 0),
        totalPaid: roundCurrency(fin?.totalPaid ?? 0),
        totalPending: roundCurrency(fin?.totalPending ?? 0),
      },
    },
  };
}

export async function getCustomerProfile(id: string) {
  const customer = await Customer.findById(id).lean();
  if (!customer) {
    throw new AppError('Customer not found', 404);
  }

  const objectId = new mongoose.Types.ObjectId(id);

  const [workStatsAgg, incomeStatsAgg] = await Promise.all([
    Work.aggregate<{
      totalWorks: number;
      completedWorks: number;
      pendingWorks: number;
      cancelledWorks: number;
      totalBilledAmount: number;
      workPaidTotal: number;
    }>([
      { $match: { customerId: objectId } },
      {
        $group: {
          _id: null,
          totalWorks: { $sum: 1 },
          completedWorks: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          pendingWorks: {
            $sum: {
              $cond: [{ $in: ['$status', ['new', 'assigned', 'in_progress', 'pending']] }, 1, 0],
            },
          },
          cancelledWorks: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
          },
          totalBilledAmount: {
            $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$totalAmount', 0] },
          },
          workPaidTotal: {
            $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$paidAmount', 0] },
          },
        },
      },
    ]),
    Income.aggregate<{
      totalReceived: number;
      paymentCount: number;
    }>([
      { $match: { customerId: objectId } },
      {
        $group: {
          _id: null,
          totalReceived: { $sum: { $ifNull: ['$signedAmount', '$amount'] } },
          paymentCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const workStats = workStatsAgg[0];
  const incomeStats = incomeStatsAgg[0];

  const totalBilledAmount = roundCurrency(workStats?.totalBilledAmount ?? 0);
  const totalIncomeReceived = roundCurrency(incomeStats?.totalReceived ?? 0);
  const workPaidTotal = roundCurrency(workStats?.workPaidTotal ?? 0);
  const totalAmountReceived =
    (incomeStats?.paymentCount ?? 0) > 0 ? totalIncomeReceived : workPaidTotal;
  const outstandingBalance = roundCurrency(Math.max(0, totalBilledAmount - totalAmountReceived));

  const { __v: _v, normalizedPhone: _norm, ...cleanCustomer } = customer as typeof customer & {
    __v?: number;
    normalizedPhone?: string;
  };

  return {
    customer: {
      ...cleanCustomer,
      _id: customer._id.toString(),
    },
    summary: {
      totalWorks: workStats?.totalWorks ?? 0,
      completedWorks: workStats?.completedWorks ?? 0,
      pendingWorks: workStats?.pendingWorks ?? 0,
      cancelledWorks: workStats?.cancelledWorks ?? 0,
      totalBilledAmount,
      totalAmountReceived,
      outstandingBalance,
      paymentCount: incomeStats?.paymentCount ?? 0,
    },
  };
}

export async function updateCustomer(id: string, input: UpdateCustomerInput) {
  const customer = await Customer.findById(id);
  if (!customer) {
    throw new AppError('Customer not found', 404);
  }

  if (input.phone !== undefined) {
    const normalized = normalizePhoneDigits(input.phone);
    const duplicate = await Customer.findOne({
      normalizedPhone: normalized,
      _id: { $ne: customer._id },
    }).lean();

    if (duplicate) {
      throw new AppError(
        `Phone number is already used by ${duplicate.customerId} (${duplicate.name})`,
        409
      );
    }
    customer.phone = input.phone;
  }

  if (input.name !== undefined) customer.name = input.name;
  if ('alternatePhone' in input) customer.alternatePhone = input.alternatePhone;
  if ('email' in input) customer.email = input.email;
  if (input.address !== undefined) customer.address = input.address;
  if (input.location !== undefined) customer.location = input.location;
  if ('notes' in input) customer.notes = input.notes;
  if (input.isArchived !== undefined) customer.isArchived = input.isArchived;

  await customer.save();
  return customer;
}

export async function archiveCustomer(id: string) {
  const customer = await Customer.findById(id);
  if (!customer) {
    throw new AppError('Customer not found', 404);
  }

  if (!customer.isArchived) {
    customer.isArchived = true;
    customer.isActive = false;
    customer.archivedAt = new Date();
    await customer.save();
  }

  return customer;
}

export async function permanentlyDeleteCustomer(id: string, force = false) {
  const customer = await Customer.findById(id).lean();
  if (!customer) {
    throw new AppError('Customer not found', 404);
  }

  const customerObjId = new mongoose.Types.ObjectId(id);
  const [workDocs, incomeCount] = await Promise.all([
    Work.find({ customerId: customerObjId }).select('_id').lean(),
    Income.countDocuments({ customerId: customerObjId }),
  ]);

  const workCount = workDocs.length;
  if (!force && (workCount > 0 || incomeCount > 0)) {
    throw new AppError(
      `Customer ${customer.customerId} has ${workCount} repair job(s) and ${incomeCount} payment record(s). Confirm Force Delete to permanently delete this customer along with those linked jobs and payments.`,
      409
    );
  }

  const workIds = workDocs.map((w) => w._id);
  await runWithOptionalTransaction(async (session) => {
    if (workIds.length > 0) {
      await Expense.updateMany(
        { workId: { $in: workIds } },
        { $unset: { workId: '' } },
        { session: session ?? undefined }
      );
    }
    if (incomeCount > 0) {
      await Income.deleteMany({ customerId: customerObjId }, { session: session ?? undefined });
    }
    if (workCount > 0) {
      await Work.deleteMany({ customerId: customerObjId }, { session: session ?? undefined });
    }
    await Customer.deleteOne({ _id: customerObjId }, { session: session ?? undefined });
  });

  return {
    id,
    customerId: customer.customerId,
    deletedWorksCount: workCount,
    deletedPaymentsCount: incomeCount,
  };
}

export async function getCustomerWorks(id: string, query: CustomerHistoryQuery) {
  const exists = await Customer.exists({ _id: id });
  if (!exists) {
    throw new AppError('Customer not found', 404);
  }

  const skip = (query.page - 1) * query.limit;
  const filter = { customerId: new mongoose.Types.ObjectId(id) };

  const [items, totalItems] = await Promise.all([
    Work.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('assignedEmployeeIds', 'name employeeCode role')
      .lean(),
    Work.countDocuments(filter),
  ]);

  return {
    items: items.map((work) => ({
      ...work,
      _id: work._id.toString(),
      balanceAmount: roundCurrency(Math.max(0, work.totalAmount - work.paidAmount)),
    })),
    pagination: buildPagination(query.page, query.limit, totalItems),
  };
}

export async function getCustomerPayments(id: string, query: CustomerHistoryQuery) {
  const exists = await Customer.exists({ _id: id });
  if (!exists) {
    throw new AppError('Customer not found', 404);
  }

  const skip = (query.page - 1) * query.limit;
  const filter = { customerId: new mongoose.Types.ObjectId(id) };

  const [items, totalItems] = await Promise.all([
    Income.find(filter)
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate('workId', 'workNumber title status')
      .lean(),
    Income.countDocuments(filter),
  ]);

  return {
    items: items.map((payment) => ({
      ...payment,
      _id: payment._id.toString(),
    })),
    pagination: buildPagination(query.page, query.limit, totalItems),
  };
}
