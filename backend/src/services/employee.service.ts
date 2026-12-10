import mongoose, { Types } from 'mongoose';
import { runWithOptionalTransaction } from '../config/database';
import {
  Attendance,
  Employee,
  Expense,
  SalaryPayment,
  SalaryRecord,
  Work,
} from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import type {
  CreateEmployeeInput,
  ListEmployeesQuery,
  UpdateEmployeeInput,
} from '../validations/employee.validation';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getEffectiveMonthString(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export async function listEmployees(query: ListEmployeesQuery) {
  const filter: Record<string, unknown> = {};

  if (query.status === 'active') {
    filter.isActive = true;
  } else if (query.status === 'inactive') {
    filter.isActive = false;
  } else if (query.activeOnly) {
    filter.isActive = true;
  }

  if (query.salaryType && query.salaryType !== 'all') {
    filter.salaryType = query.salaryType;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { name: regex },
      { phone: regex },
      { employeeCode: regex },
      { address: regex },
    ];
  }

  const employees = await Employee.find(filter)
    .sort({ isActive: -1, name: 1, createdAt: -1 })
    .lean();

  if (employees.length === 0) {
    return [];
  }

  const empIds = employees.map((e) => e._id);
  const currentMonth = getEffectiveMonthString();
  const monthStart = new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), 1));
  const monthEnd = new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth() + 1, 1));

  const [workStatsAgg, salaryRecordsPendingAgg, currentMonthPaymentsAgg, attendanceAgg] =
    await Promise.all([
      Work.aggregate<{
        _id: Types.ObjectId;
        assignedWorksCount: number;
        completedWorksCount: number;
      }>([
        { $unwind: '$assignedEmployeeIds' },
        { $match: { assignedEmployeeIds: { $in: empIds } } },
        {
          $group: {
            _id: '$assignedEmployeeIds',
            assignedWorksCount: { $sum: 1 },
            completedWorksCount: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
          },
        },
      ]),
      SalaryRecord.aggregate<{
        _id: Types.ObjectId;
        totalPending: number;
        hasCurrentMonthRecord: number;
      }>([
        { $match: { employeeId: { $in: empIds } } },
        {
          $group: {
            _id: '$employeeId',
            totalPending: { $sum: '$pendingAmount' },
            hasCurrentMonthRecord: {
              $max: { $cond: [{ $eq: ['$salaryMonth', currentMonth] }, 1, 0] },
            },
          },
        },
      ]),
      SalaryPayment.aggregate<{
        _id: Types.ObjectId;
        totalPaidThisMonth: number;
        hasFullSalaryPayment: number;
      }>([
        {
          $match: {
            employeeId: { $in: empIds },
            paymentMonth: currentMonth,
            status: 'paid',
          },
        },
        {
          $group: {
            _id: '$employeeId',
            totalPaidThisMonth: { $sum: '$netAmount' },
            hasFullSalaryPayment: {
              $max: { $cond: [{ $eq: ['$paymentType', 'salary'] }, 1, 0] },
            },
          },
        },
      ]),
      Attendance.aggregate<{ _id: Types.ObjectId; eligibleDays: number }>([
        {
          $match: {
            employeeId: { $in: empIds },
            date: { $gte: monthStart, $lt: monthEnd },
            status: { $in: ['present', 'half_day', 'paid_leave', 'leave'] },
          },
        },
        {
          $group: {
            _id: '$employeeId',
            eligibleDays: {
              $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 0.5, 1] },
            },
          },
        },
      ]),
    ]);

  const workStatsMap = new Map(workStatsAgg.map((item) => [item._id.toString(), item]));
  const salaryPendingMap = new Map(
    salaryRecordsPendingAgg.map((item) => [item._id.toString(), item])
  );
  const currentPaymentMap = new Map(
    currentMonthPaymentsAgg.map((item) => [item._id.toString(), item])
  );
  const attendanceMap = new Map(attendanceAgg.map((item) => [item._id.toString(), item.eligibleDays]));

  return employees.map((emp) => {
    const id = emp._id.toString();
    const wStats = workStatsMap.get(id);
    const recInfo = salaryPendingMap.get(id);
    const payInfo = currentPaymentMap.get(id);
    const workedDaysThisMonth = attendanceMap.get(id) ?? 0;

    let pendingSalary = roundCurrency(recInfo?.totalPending ?? 0);
    if ((recInfo?.hasCurrentMonthRecord ?? 0) === 0 && emp.isActive && (payInfo?.hasFullSalaryPayment ?? 0) === 0) {
      const est =
        emp.salaryType === 'monthly'
          ? emp.monthlySalary || emp.baseSalary
          : roundCurrency(workedDaysThisMonth * (emp.dailyWage || emp.baseSalary));
      const estPending = Math.max(0, roundCurrency(est - (payInfo?.totalPaidThisMonth ?? 0)));
      pendingSalary = roundCurrency(pendingSalary + estPending);
    }

    return {
      ...emp,
      monthlySalary: emp.monthlySalary || (emp.salaryType === 'monthly' ? emp.baseSalary : 0),
      dailyWage: emp.dailyWage || (emp.salaryType === 'daily' ? emp.baseSalary : 0),
      assignedWorksCount: wStats?.assignedWorksCount ?? 0,
      completedWorksCount: wStats?.completedWorksCount ?? 0,
      workedDaysThisMonth,
      pendingSalary,
    };
  });
}

export async function createEmployee(input: CreateEmployeeInput, adminId?: string) {
  const existingPhone = await Employee.findOne({ phone: input.phone.trim() }).lean();
  if (existingPhone) {
    throw new AppError('An employee with this phone number already exists', 409);
  }

  const salaryType = input.salaryType ?? 'monthly';
  const resolvedBase =
    input.baseSalary ??
    (salaryType === 'monthly' ? input.monthlySalary ?? 0 : input.dailyWage ?? 0);

  const employee = await Employee.create({
    ...input,
    salaryType,
    baseSalary: roundCurrency(resolvedBase),
    monthlySalary:
      salaryType === 'monthly'
        ? roundCurrency(input.monthlySalary ?? resolvedBase)
        : roundCurrency(input.monthlySalary ?? 0),
    dailyWage:
      salaryType === 'daily'
        ? roundCurrency(input.dailyWage ?? resolvedBase)
        : roundCurrency(input.dailyWage ?? 0),
    createdBy: adminId ? new mongoose.Types.ObjectId(adminId) : undefined,
  });

  return employee.toObject();
}

export async function updateEmployee(id: string, input: UpdateEmployeeInput) {
  const employee = await Employee.findById(id);
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  if (input.phone && input.phone.trim() !== employee.phone) {
    const duplicate = await Employee.findOne({
      phone: input.phone.trim(),
      _id: { $ne: employee._id },
    }).lean();
    if (duplicate) {
      throw new AppError('Another employee already uses this phone number', 409);
    }
    employee.phone = input.phone.trim();
  }

  if (input.name !== undefined) employee.name = input.name;
  if ('email' in input) employee.email = input.email;
  if (input.address !== undefined) employee.address = input.address;
  if (input.role !== undefined) employee.role = input.role;
  if (input.joiningDate !== undefined) employee.joiningDate = input.joiningDate;
  if (input.isActive !== undefined) employee.isActive = input.isActive;
  if (input.notes !== undefined) employee.notes = input.notes;

  const nextSalaryType = input.salaryType ?? employee.salaryType;
  employee.salaryType = nextSalaryType;

  if (input.monthlySalary !== undefined) {
    employee.monthlySalary = roundCurrency(input.monthlySalary);
    if (nextSalaryType === 'monthly' && input.baseSalary === undefined) {
      employee.baseSalary = employee.monthlySalary;
    }
  }
  if (input.dailyWage !== undefined) {
    employee.dailyWage = roundCurrency(input.dailyWage);
    if (nextSalaryType === 'daily' && input.baseSalary === undefined) {
      employee.baseSalary = employee.dailyWage;
    }
  }
  if (input.baseSalary !== undefined) {
    employee.baseSalary = roundCurrency(input.baseSalary);
    if (nextSalaryType === 'monthly' && input.monthlySalary === undefined) {
      employee.monthlySalary = employee.baseSalary;
    } else if (nextSalaryType === 'daily' && input.dailyWage === undefined) {
      employee.dailyWage = employee.baseSalary;
    }
  } else if (input.salaryType !== undefined) {
    if (nextSalaryType === 'monthly' && employee.monthlySalary > 0) {
      employee.baseSalary = employee.monthlySalary;
    } else if (nextSalaryType === 'daily' && employee.dailyWage > 0) {
      employee.baseSalary = employee.dailyWage;
    }
  }

  await employee.save();
  return employee.toObject();
}

export async function updateEmployeeStatus(id: string, isActive: boolean) {
  const employee = await Employee.findById(id);
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }
  employee.isActive = isActive;
  await employee.save();
  return employee.toObject();
}

export async function getEmployeeWorkHistory(employeeId: string) {
  const employee = await Employee.findById(employeeId).lean();
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const empObjectId = new mongoose.Types.ObjectId(employeeId);

  const works = await Work.find({
    $or: [
      { assignedEmployeeIds: empObjectId },
      { 'assignmentHistory.employeeId': empObjectId },
    ],
  })
    .sort({ createdAt: -1 })
    .populate('customerId', 'customerId name phone location')
    .lean();

  const mappedWorks = works.map((work) => {
    const isCurrentlyAssigned = work.assignedEmployeeIds.some(
      (id) => id.toString() === employeeId
    );
    const employeeAssignments = (work.assignmentHistory ?? []).filter(
      (entry) => entry.employeeId.toString() === employeeId
    );

    return {
      _id: work._id,
      workNumber: work.workNumber,
      title: work.title,
      status: work.status,
      priority: work.priority,
      serviceType: work.serviceType,
      registrationDate: work.registrationDate,
      scheduledDate: work.scheduledDate,
      actualStartDate: work.actualStartDate,
      completedDate: work.completedDate,
      workingDays: work.workingDays ?? 0,
      totalAmount: work.totalAmount,
      paidAmount: work.paidAmount,
      balanceAmount: roundCurrency(Math.max(0, work.totalAmount - work.paidAmount)),
      paymentStatus: work.paymentStatus,
      customerId: work.customerId,
      isCurrentlyAssigned,
      employeeAssignments,
    };
  });

  return {
    employee,
    works: mappedWorks,
  };
}

export async function getEmployeeProfile(employeeId: string) {
  const workHistory = await getEmployeeWorkHistory(employeeId);
  const empObjectId = new mongoose.Types.ObjectId(employeeId);
  const employee = workHistory.employee;

  const [attendanceRecords, salaryRecords, salaryPayments] = await Promise.all([
    Attendance.find({ employeeId: empObjectId })
      .sort({ date: -1 })
      .populate('markedBy', 'name email')
      .lean(),
    SalaryRecord.find({ employeeId: empObjectId })
      .sort({ salaryMonth: -1 })
      .lean(),
    SalaryPayment.find({ employeeId: empObjectId })
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean(),
  ]);

  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let weeklyOffDays = 0;
  let absentDays = 0;
  let totalOvertimeHours = 0;

  for (const rec of attendanceRecords) {
    totalOvertimeHours += rec.overtimeHours ?? 0;
    switch (rec.status) {
      case 'present':
        presentDays += 1;
        break;
      case 'half_day':
        halfDays += 1;
        break;
      case 'paid_leave':
      case 'leave':
        paidLeaveDays += 1;
        break;
      case 'weekly_off':
        weeklyOffDays += 1;
        break;
      case 'absent':
        absentDays += 1;
        break;
    }
  }

  const totalWorkingDays = roundCurrency(presentDays + halfDays * 0.5);
  const eligiblePaidDays = roundCurrency(totalWorkingDays + paidLeaveDays + weeklyOffDays);

  let totalEarnedSalary = 0;
  let totalPendingFromRecords = 0;
  for (const sr of salaryRecords) {
    totalEarnedSalary = roundCurrency(totalEarnedSalary + sr.earnedSalary);
    totalPendingFromRecords = roundCurrency(totalPendingFromRecords + sr.pendingAmount);
  }

  let totalPaidSalary = 0;
  let totalAdvancesPaid = 0;
  for (const sp of salaryPayments) {
    if (sp.status !== 'paid') continue;
    totalPaidSalary = roundCurrency(totalPaidSalary + sp.netAmount);
    if (sp.paymentType === 'advance') {
      totalAdvancesPaid = roundCurrency(totalAdvancesPaid + sp.netAmount);
    }
  }

  // Include current month ungenerated estimate if applicable
  const currentMonth = getEffectiveMonthString();
  const hasCurrentMonthRecord = salaryRecords.some((r) => r.salaryMonth === currentMonth);
  const currentMonthFullPaid = salaryPayments.some(
    (p) => p.status === 'paid' && p.paymentMonth === currentMonth && (!p.paymentType || p.paymentType === 'salary')
  );
  const currentMonthPartialPaid = salaryPayments
    .filter((p) => p.status === 'paid' && p.paymentMonth === currentMonth)
    .reduce((sum, p) => roundCurrency(sum + p.netAmount), 0);

  let estimatedCurrentPending = 0;
  if (!hasCurrentMonthRecord && employee.isActive && !currentMonthFullPaid) {
    const now = new Date();
    const curStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    const curEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
    let curEligible = 0;
    for (const rec of attendanceRecords) {
      if (rec.date >= curStart && rec.date < curEnd) {
        if (rec.status === 'present' || rec.status === 'paid_leave' || rec.status === 'leave') {
          curEligible += 1;
        } else if (rec.status === 'half_day') {
          curEligible += 0.5;
        }
      }
    }
    const baseEst =
      employee.salaryType === 'monthly'
        ? employee.monthlySalary || employee.baseSalary
        : roundCurrency(curEligible * (employee.dailyWage || employee.baseSalary));
    estimatedCurrentPending = Math.max(0, roundCurrency(baseEst - currentMonthPartialPaid));
  }

  const pendingSalary = roundCurrency(totalPendingFromRecords + estimatedCurrentPending);

  const completedWorksCount = workHistory.works.filter((w) => w.status === 'completed').length;
  const activeAssignedCount = workHistory.works.filter((w) => w.isCurrentlyAssigned).length;

  return {
    employee: {
      ...employee,
      monthlySalary:
        employee.monthlySalary || (employee.salaryType === 'monthly' ? employee.baseSalary : 0),
      dailyWage: employee.dailyWage || (employee.salaryType === 'daily' ? employee.baseSalary : 0),
    },
    workSummary: {
      totalWorks: workHistory.works.length,
      completedWorks: completedWorksCount,
      currentlyAssignedWorks: activeAssignedCount,
    },
    works: workHistory.works,
    attendanceSummary: {
      totalRecords: attendanceRecords.length,
      presentDays,
      halfDays,
      paidLeaveDays,
      weeklyOffDays,
      absentDays,
      totalWorkingDays,
      eligiblePaidDays,
      totalOvertimeHours: roundCurrency(totalOvertimeHours),
    },
    attendanceHistory: attendanceRecords,
    salarySummary: {
      totalEarnedSalary,
      totalPaidSalary,
      totalAdvancesPaid,
      pendingSalary,
      generatedRecordsCount: salaryRecords.length,
      paymentsCount: salaryPayments.filter((p) => p.status === 'paid').length,
    },
    salaryRecords,
    paymentHistory: salaryPayments,
  };
}

export async function deleteEmployee(id: string, force = false) {
  const employee = await Employee.findById(id).lean();
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const empObjId = new mongoose.Types.ObjectId(id);
  const [worksCount, attendanceCount, salaryRecordsCount, paymentDocs] = await Promise.all([
    Work.countDocuments({
      $or: [
        { assignedEmployeeIds: empObjId },
        { 'assignmentHistory.employeeId': empObjId },
      ],
    }),
    Attendance.countDocuments({ employeeId: empObjId }),
    SalaryRecord.countDocuments({ employeeId: empObjId }),
    SalaryPayment.find({ employeeId: empObjId }).select('_id').lean(),
  ]);

  const paymentsCount = paymentDocs.length;
  if (!force && (worksCount > 0 || attendanceCount > 0 || salaryRecordsCount > 0 || paymentsCount > 0)) {
    throw new AppError(
      `Employee ${employee.employeeCode} has ${worksCount} work assignment(s), ${attendanceCount} attendance log(s), ${salaryRecordsCount} salary record(s), and ${paymentsCount} salary voucher(s). Confirm Force Delete to remove employee and all linked payroll & attendance records.`,
      409
    );
  }

  const paymentIds = paymentDocs.map((p) => p._id);

  await runWithOptionalTransaction(async (session) => {
    if (worksCount > 0) {
      await Work.updateMany(
        {
          $or: [
            { assignedEmployeeIds: empObjId },
            { 'assignmentHistory.employeeId': empObjId },
          ],
        },
        {
          $pull: {
            assignedEmployeeIds: empObjId,
            assignmentHistory: { employeeId: empObjId },
          },
        },
        { session: session ?? undefined }
      );
    }
    if (paymentIds.length > 0) {
      await Expense.deleteMany(
        { salaryPaymentId: { $in: paymentIds } },
        { session: session ?? undefined }
      );
      await SalaryPayment.deleteMany({ employeeId: empObjId }, { session: session ?? undefined });
    }
    if (salaryRecordsCount > 0) {
      await SalaryRecord.deleteMany({ employeeId: empObjId }, { session: session ?? undefined });
    }
    if (attendanceCount > 0) {
      await Attendance.deleteMany({ employeeId: empObjId }, { session: session ?? undefined });
    }
    await Employee.deleteOne({ _id: empObjId }, { session: session ?? undefined });
  });

  return {
    id,
    employeeCode: employee.employeeCode,
  };
}
