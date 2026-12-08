import mongoose, { Types } from 'mongoose';
import { Employee, Work } from '../models';
import { AppError } from '../utils/AppError';
import { roundCurrency } from '../utils/money';
import type { CreateEmployeeInput, ListEmployeesQuery } from '../validations/employee.validation';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listEmployees(query: ListEmployeesQuery) {
  const filter: Record<string, unknown> = {};
  if (query.activeOnly) {
    filter.isActive = true;
  }
  if (query.search) {
    const escaped = escapeRegex(query.search);
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { employeeCode: { $regex: escaped, $options: 'i' } },
      { phone: { $regex: escaped, $options: 'i' } },
    ];
  }

  const items = await Employee.find(filter).sort({ name: 1 }).lean();
  return items.map((emp) => ({
    ...emp,
    _id: emp._id.toString(),
  }));
}

export async function createEmployee(input: CreateEmployeeInput, adminId: string) {
  const existingPhone = await Employee.findOne({ phone: input.phone }).lean();
  if (existingPhone) {
    throw new AppError(
      `An employee (${existingPhone.employeeCode} - ${existingPhone.name}) already uses this phone number`,
      409
    );
  }

  const employee = await Employee.create({
    ...(input.employeeCode ? { employeeCode: input.employeeCode } : {}),
    name: input.name,
    phone: input.phone,
    email: input.email,
    address: input.address,
    role: input.role,
    salaryType: input.salaryType,
    baseSalary: input.baseSalary,
    joiningDate: input.joiningDate ?? new Date(),
    notes: input.notes,
    isActive: true,
    createdBy: new Types.ObjectId(adminId),
  });

  return employee;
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
    .select(
      'workNumber title status priority serviceType registrationDate scheduledDate actualStartDate completedDate workingDays totalAmount paidAmount paymentStatus customerId assignedEmployeeIds assignmentHistory createdAt'
    )
    .lean();

  return {
    employee: {
      ...employee,
      _id: employee._id.toString(),
    },
    works: works.map((work) => {
      const empAssignments = (work.assignmentHistory ?? []).filter(
        (entry) => entry.employeeId?.toString() === employeeId
      );
      const isCurrentlyAssigned = (work.assignedEmployeeIds ?? []).some(
        (id) => id.toString() === employeeId
      );
      return {
        ...work,
        _id: work._id.toString(),
        balanceAmount: roundCurrency(Math.max(0, work.totalAmount - work.paidAmount)),
        isCurrentlyAssigned,
        employeeAssignments: empAssignments,
      };
    }),
  };
}
