import mongoose, { Types } from 'mongoose';
import { Attendance, Employee, SalaryRecord, type AttendanceStatus } from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import type {
  AttendanceReportQuery,
  BulkMarkAttendanceInput,
  CorrectAttendanceInput,
  ListAttendanceQuery,
  MarkAttendanceInput,
} from '../validations/attendance.validation';

function parseUtcDateOnly(value: string): Date {
  const isoOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (isoOnly) {
    const year = Number(isoOnly[1]);
    const month = Number(isoOnly[2]) - 1;
    const day = Number(isoOnly[3]);
    const dt = new Date(Date.UTC(year, month, day));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month ||
      dt.getUTCDate() !== day
    ) {
      throw new AppError(`Invalid calendar date: ${value}`, 400);
    }
    return dt;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid attendance date: ${value}`, 400);
  }
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

function formatUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveDateRange(query: {
  month?: string;
  year?: number;
  date?: string;
  startDate?: string;
  endDate?: string;
}): { start: Date; end: Date; label: string } {
  if (query.date) {
    const start = parseUtcDateOnly(query.date);
    const end = new Date(start.getTime() + 86400000);
    return { start, end, label: formatUtcDateKey(start) };
  }

  if (query.startDate || query.endDate) {
    const start = query.startDate
      ? parseUtcDateOnly(query.startDate)
      : new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), 1));
    const endBase = query.endDate ? parseUtcDateOnly(query.endDate) : parseUtcDateOnly(formatUtcDateKey(new Date()));
    const end = new Date(endBase.getTime() + 86400000);
    if (start >= end) {
      throw new AppError('Start date must be on or before end date', 400);
    }
    return {
      start,
      end,
      label: `${formatUtcDateKey(start)} to ${formatUtcDateKey(endBase)}`,
    };
  }

  if (query.month) {
    const [y, m] = query.month.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m, 1));
    return { start, end, label: query.month };
  }

  if (query.year) {
    const start = new Date(Date.UTC(query.year, 0, 1));
    const end = new Date(Date.UTC(query.year + 1, 0, 1));
    return { start, end, label: String(query.year) };
  }

  const now = new Date();
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 1));
  return {
    start,
    end,
    label: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
  };
}

export async function markAttendance(input: MarkAttendanceInput, adminId?: string) {
  const employee = await Employee.findById(input.employeeId).lean();
  if (!employee) {
    throw new AppError('Employee not found', 404);
  }

  const normalizedDate = parseUtcDateOnly(input.date);
  const dateKey = formatUtcDateKey(normalizedDate);

  const existing = await Attendance.findOne({
    employeeId: employee._id,
    date: normalizedDate,
  }).lean();

  if (existing) {
    throw new AppError(
      `Attendance already marked for ${employee.name} on ${dateKey}. Use attendance correction to modify it.`,
      409
    );
  }

  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;

  try {
    const doc = await Attendance.create({
      employeeId: employee._id,
      date: normalizedDate,
      status: input.status,
      checkInTime: input.checkInTime,
      checkOutTime: input.checkOutTime,
      overtimeHours: input.overtimeHours ?? 0,
      notes: input.notes,
      markedBy: adminObjectId,
      auditHistory: [
        {
          action: 'marked',
          newStatus: input.status,
          newOvertimeHours: input.overtimeHours ?? 0,
          newNotes: input.notes,
          performedBy: adminObjectId,
          performedAt: new Date(),
        },
      ],
    });

    return Attendance.findById(doc._id)
      .populate('employeeId', 'employeeCode name phone role salaryType isActive')
      .lean();
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new AppError(
        `Attendance already marked for ${employee.name} on ${dateKey}. Use attendance correction to modify it.`,
        409
      );
    }
    throw error;
  }
}

export async function bulkMarkAttendance(input: BulkMarkAttendanceInput, adminId?: string) {
  const normalizedDate = parseUtcDateOnly(input.date);
  const dateKey = formatUtcDateKey(normalizedDate);
  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;

  const uniqueEmployeeIds = Array.from(new Set(input.entries.map((entry) => entry.employeeId)));
  const employees = await Employee.find({ _id: { $in: uniqueEmployeeIds } }).lean();
  const employeeMap = new Map(employees.map((e) => [e._id.toString(), e]));

  for (const empId of uniqueEmployeeIds) {
    if (!employeeMap.has(empId)) {
      throw new AppError(`Employee not found: ${empId}`, 404);
    }
  }

  const existingRecords = await Attendance.find({
    employeeId: { $in: uniqueEmployeeIds },
    date: normalizedDate,
  })
    .select('employeeId')
    .lean();
  const existingSet = new Set(existingRecords.map((r) => r.employeeId.toString()));

  const createdIds: Types.ObjectId[] = [];
  const skipped: Array<{ employeeId: string; employeeName: string; reason: string }> = [];
  const seenInBatch = new Set<string>();

  for (const entry of input.entries) {
    const emp = employeeMap.get(entry.employeeId)!;
    if (seenInBatch.has(entry.employeeId) || existingSet.has(entry.employeeId)) {
      skipped.push({
        employeeId: entry.employeeId,
        employeeName: emp.name,
        reason: `Already marked for ${dateKey}`,
      });
      continue;
    }
    seenInBatch.add(entry.employeeId);

    const created = await Attendance.create({
      employeeId: emp._id,
      date: normalizedDate,
      status: entry.status,
      checkInTime: entry.checkInTime,
      checkOutTime: entry.checkOutTime,
      overtimeHours: entry.overtimeHours ?? 0,
      notes: entry.notes,
      markedBy: adminObjectId,
      auditHistory: [
        {
          action: 'marked',
          newStatus: entry.status,
          newOvertimeHours: entry.overtimeHours ?? 0,
          newNotes: entry.notes,
          performedBy: adminObjectId,
          performedAt: new Date(),
        },
      ],
    });
    createdIds.push(created._id);
  }

  const items = createdIds.length
    ? await Attendance.find({ _id: { $in: createdIds } })
        .populate('employeeId', 'employeeCode name phone role salaryType isActive')
        .lean()
    : [];

  return {
    date: dateKey,
    createdCount: items.length,
    skippedCount: skipped.length,
    createdItems: items,
    skipped,
  };
}

export async function correctAttendance(
  attendanceId: string,
  input: CorrectAttendanceInput,
  adminId?: string
) {
  const attendance = await Attendance.findById(attendanceId);
  if (!attendance) {
    throw new AppError('Attendance record not found', 404);
  }

  const previousStatus: AttendanceStatus = attendance.status;
  const previousOvertimeHours = attendance.overtimeHours ?? 0;
  const previousNotes = attendance.notes;

  attendance.status = input.status;
  if ('checkInTime' in input) attendance.checkInTime = input.checkInTime;
  if ('checkOutTime' in input) attendance.checkOutTime = input.checkOutTime;
  if (input.overtimeHours !== undefined) attendance.overtimeHours = input.overtimeHours;
  if (input.notes !== undefined) attendance.notes = input.notes;

  const adminObjectId = adminId ? new mongoose.Types.ObjectId(adminId) : undefined;
  attendance.markedBy = adminObjectId ?? attendance.markedBy;

  attendance.auditHistory.push({
    action: 'corrected',
    previousStatus,
    newStatus: attendance.status,
    previousOvertimeHours,
    newOvertimeHours: attendance.overtimeHours ?? 0,
    previousNotes,
    newNotes: attendance.notes,
    reason: input.reason,
    performedBy: adminObjectId,
    performedAt: new Date(),
  });

  await attendance.save();

  return Attendance.findById(attendance._id)
    .populate('employeeId', 'employeeCode name phone role salaryType isActive')
    .populate('markedBy', 'name email')
    .populate('auditHistory.performedBy', 'name email')
    .lean();
}

export async function listAttendance(query: ListAttendanceQuery) {
  const range = resolveDateRange(query);
  const filter: Record<string, unknown> = {
    date: { $gte: range.start, $lt: range.end },
  };

  if (query.employeeId) {
    filter.employeeId = new mongoose.Types.ObjectId(query.employeeId);
  }
  if (query.status && query.status !== 'all') {
    if (query.status === 'paid_leave') {
      filter.status = { $in: ['paid_leave', 'leave'] };
    } else {
      filter.status = query.status;
    }
  }

  const items = await Attendance.find(filter)
    .sort({ date: -1, createdAt: -1 })
    .populate('employeeId', 'employeeCode name phone role salaryType baseSalary monthlySalary dailyWage isActive')
    .populate('markedBy', 'name email')
    .populate('auditHistory.performedBy', 'name email')
    .lean();

  const counts = {
    total: items.length,
    present: 0,
    absent: 0,
    half_day: 0,
    paid_leave: 0,
    weekly_off: 0,
  };

  for (const item of items) {
    if (item.status === 'present') counts.present += 1;
    else if (item.status === 'absent') counts.absent += 1;
    else if (item.status === 'half_day') counts.half_day += 1;
    else if (item.status === 'paid_leave' || item.status === 'leave') counts.paid_leave += 1;
    else if (item.status === 'weekly_off') counts.weekly_off += 1;
  }

  return {
    range: {
      startDate: formatUtcDateKey(range.start),
      endDate: formatUtcDateKey(new Date(range.end.getTime() - 86400000)),
      label: range.label,
    },
    counts,
    items,
  };
}

export async function getAttendanceReports(query: AttendanceReportQuery) {
  const range = resolveDateRange(query);

  const empFilter: Record<string, unknown> = {};
  if (query.employeeId) {
    empFilter._id = new mongoose.Types.ObjectId(query.employeeId);
  }

  const [employees, attendanceRows] = await Promise.all([
    Employee.find(empFilter)
      .sort({ isActive: -1, name: 1 })
      .select('employeeCode name phone role salaryType baseSalary monthlySalary dailyWage isActive')
      .lean(),
    Attendance.find({
      date: { $gte: range.start, $lt: range.end },
      ...(query.employeeId ? { employeeId: new mongoose.Types.ObjectId(query.employeeId) } : {}),
    })
      .sort({ date: 1 })
      .lean(),
  ]);

  const byEmployee = new Map<
    string,
    {
      presentDays: number;
      absentDays: number;
      halfDays: number;
      paidLeaveDays: number;
      weeklyOffDays: number;
      overtimeHours: number;
      totalMarkedDays: number;
      correctedCount: number;
    }
  >();

  const dailySummaryMap = new Map<
    string,
    {
      date: string;
      present: number;
      absent: number;
      half_day: number;
      paid_leave: number;
      weekly_off: number;
      total: number;
    }
  >();

  const summary = {
    totalRecords: attendanceRows.length,
    presentDays: 0,
    absentDays: 0,
    halfDays: 0,
    paidLeaveDays: 0,
    weeklyOffDays: 0,
    totalOvertimeHours: 0,
    eligiblePaidDays: 0,
    correctionsCount: 0,
  };

  for (const row of attendanceRows) {
    const empId = row.employeeId.toString();
    const bucket = byEmployee.get(empId) ?? {
      presentDays: 0,
      absentDays: 0,
      halfDays: 0,
      paidLeaveDays: 0,
      weeklyOffDays: 0,
      overtimeHours: 0,
      totalMarkedDays: 0,
      correctedCount: 0,
    };

    const dateKey = formatUtcDateKey(row.date);
    const dayBucket = dailySummaryMap.get(dateKey) ?? {
      date: dateKey,
      present: 0,
      absent: 0,
      half_day: 0,
      paid_leave: 0,
      weekly_off: 0,
      total: 0,
    };

    const corrections = (row.auditHistory ?? []).filter((a) => a.action === 'corrected').length;
    bucket.totalMarkedDays += 1;
    bucket.overtimeHours = roundCurrency(bucket.overtimeHours + (row.overtimeHours ?? 0));
    bucket.correctedCount += corrections;
    summary.totalOvertimeHours = roundCurrency(summary.totalOvertimeHours + (row.overtimeHours ?? 0));
    summary.correctionsCount += corrections;
    dayBucket.total += 1;

    switch (row.status) {
      case 'present':
        bucket.presentDays += 1;
        summary.presentDays += 1;
        dayBucket.present += 1;
        break;
      case 'absent':
        bucket.absentDays += 1;
        summary.absentDays += 1;
        dayBucket.absent += 1;
        break;
      case 'half_day':
        bucket.halfDays += 1;
        summary.halfDays += 1;
        dayBucket.half_day += 1;
        break;
      case 'paid_leave':
      case 'leave':
        bucket.paidLeaveDays += 1;
        summary.paidLeaveDays += 1;
        dayBucket.paid_leave += 1;
        break;
      case 'weekly_off':
        bucket.weeklyOffDays += 1;
        summary.weeklyOffDays += 1;
        dayBucket.weekly_off += 1;
        break;
    }

    byEmployee.set(empId, bucket);
    dailySummaryMap.set(dateKey, dayBucket);
  }

  summary.eligiblePaidDays = roundCurrency(
    summary.presentDays + summary.halfDays * 0.5 + summary.paidLeaveDays + summary.weeklyOffDays
  );

  const employeeBreakdown = employees.map((emp) => {
    const stats = byEmployee.get(emp._id.toString()) ?? {
      presentDays: 0,
      absentDays: 0,
      halfDays: 0,
      paidLeaveDays: 0,
      weeklyOffDays: 0,
      overtimeHours: 0,
      totalMarkedDays: 0,
      correctedCount: 0,
    };

    const effectiveWorkingDays = roundCurrency(stats.presentDays + stats.halfDays * 0.5);
    const eligiblePaidDays = roundCurrency(
      effectiveWorkingDays + stats.paidLeaveDays + stats.weeklyOffDays
    );
    const attendanceRate =
      stats.totalMarkedDays > 0
        ? roundCurrency(((stats.presentDays + stats.halfDays * 0.5) / stats.totalMarkedDays) * 100)
        : 0;

    return {
      employeeId: emp._id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      role: emp.role,
      salaryType: emp.salaryType,
      isActive: emp.isActive,
      ...stats,
      effectiveWorkingDays,
      eligiblePaidDays,
      attendanceRate,
    };
  });

  return {
    range: {
      startDate: formatUtcDateKey(range.start),
      endDate: formatUtcDateKey(new Date(range.end.getTime() - 86400000)),
      label: range.label,
    },
    summary,
    employeeBreakdown,
    dailyBreakdown: Array.from(dailySummaryMap.values()),
  };
}

export async function deleteAttendance(attendanceId: string, force = false) {
  const attendance = await Attendance.findById(attendanceId).lean();
  if (!attendance) {
    throw new AppError('Attendance record not found', 404);
  }

  const salaryMonth = formatUtcDateKey(attendance.date).slice(0, 7);
  const generatedRecord = await SalaryRecord.findOne({
    employeeId: attendance.employeeId,
    salaryMonth,
  })
    .select('salaryId')
    .lean();

  if (!force && generatedRecord) {
    throw new AppError(
      `Monthly payroll ${generatedRecord.salaryId} is already generated for ${salaryMonth}. Confirm Force Delete to remove this attendance entry.`,
      409
    );
  }

  await Attendance.deleteOne({ _id: attendance._id });
  return {
    id: attendanceId,
    date: formatUtcDateKey(attendance.date),
  };
}
