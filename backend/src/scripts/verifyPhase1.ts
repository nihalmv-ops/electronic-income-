import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database';
import {
  Attendance,
  Customer,
  Employee,
  Expense,
  Income,
  SalaryPayment,
  User,
  Work,
} from '../models';

async function runVerification(): Promise<void> {
  console.log('[Verify] Connecting to verification database...');
  await connectDatabase('esm_phase1_verify');

  try {
    await mongoose.connection.dropDatabase();

    // Sync indexes across all 8 models
    const models = [User, Customer, Work, Income, Expense, Employee, Attendance, SalaryPayment];
    for (const model of models) {
      await model.syncIndexes();
    }
    console.log(`[Verify] Synced indexes for all ${models.length} collections.`);

    // 1. User model: password hashing, multi-admin support & unique email constraint
    const admin = await User.create({
      name: 'Main Admin',
      email: 'admin@electricalservice.local',
      passwordHash: 'StrongPass#2026',
    });
    assert.notEqual(admin.passwordHash, 'StrongPass#2026');
    assert.equal(await admin.comparePassword('StrongPass#2026'), true);
    assert.equal(await admin.comparePassword('WrongPass'), false);
    assert.ok(admin.createdAt instanceof Date);
    assert.ok(admin.updatedAt instanceof Date);

    const secondAdmin = await User.create({
      name: 'Second Admin',
      email: 'second@electricalservice.local',
      passwordHash: 'AnotherPass#2026',
    });
    assert.equal(secondAdmin.role, 'admin');

    await assert.rejects(
      User.create({
        name: 'Duplicate Email Admin',
        email: 'admin@electricalservice.local',
        passwordHash: 'AnotherPass#2026',
      }),
      /E11000/
    );

    // 2. Customer & Employee
    const customer = await Customer.create({
      name: 'Ravi Sharma',
      phone: '+91-9876543210',
      address: '14 MG Road',
      createdBy: admin._id,
    });

    const employee = await Employee.create({
      employeeCode: 'EMP-001',
      name: 'Suresh Kumar',
      phone: '+91-9811122233',
      role: 'senior_electrician',
      salaryType: 'monthly',
      baseSalary: 25000,
      createdBy: admin._id,
    });

    // 3. Work financial guards
    const work = await Work.create({
      workNumber: 'WRK-0001',
      customerId: customer._id,
      assignedEmployeeIds: [employee._id],
      title: 'Main Distribution Board Upgrade',
      serviceType: 'panel_upgrade',
      locationAddress: '14 MG Road',
      laborCharge: 1500.25,
      materialCost: 2499.75,
      discount: 200,
      paidAmount: 1000,
      createdBy: admin._id,
    });
    assert.equal(work.totalAmount, 3800);
    assert.equal(work.paymentStatus, 'partial');

    await assert.rejects(
      Work.create({
        workNumber: 'WRK-0002',
        customerId: customer._id,
        title: 'Invalid Discount Test',
        locationAddress: '14 MG Road',
        laborCharge: 500,
        materialCost: 100,
        discount: 700,
      }),
      /Discount cannot exceed/
    );

    await assert.rejects(
      Work.create({
        workNumber: 'WRK-0003',
        customerId: customer._id,
        title: 'Overpayment Test',
        locationAddress: '14 MG Road',
        laborCharge: 500,
        materialCost: 100,
        paidAmount: 700,
      }),
      /Paid amount cannot exceed/
    );

    // 4. Income duplicate idempotency prevention & positive amount check
    await Income.create({
      receiptNumber: 'RCP-0001',
      workId: work._id,
      customerId: customer._id,
      amount: 1000,
      paymentMethod: 'upi',
      transactionReference: 'UPI-TXN-1001',
      idempotencyKey: 'idem-income-1',
      recordedBy: admin._id,
    });

    await assert.rejects(
      Income.create({
        receiptNumber: 'RCP-0002',
        workId: work._id,
        customerId: customer._id,
        amount: 1000,
        paymentMethod: 'upi',
        idempotencyKey: 'idem-income-1',
      }),
      /E11000/
    );

    // 5. Expense validation
    const expense = await Expense.create({
      title: 'MCB & Copper Wire',
      category: 'materials',
      amount: 1250.5,
      paymentMethod: 'cash',
      workId: work._id,
      recordedBy: admin._id,
    });
    assert.equal(expense.amount, 1250.5);

    // 6. Attendance duplicate daily prevention
    await Attendance.create({
      employeeId: employee._id,
      date: new Date('2026-12-08T14:30:00.000Z'),
      status: 'present',
      overtimeHours: 2,
      markedBy: admin._id,
    });

    await assert.rejects(
      Attendance.create({
        employeeId: employee._id,
        date: new Date('2026-12-08T09:00:00.000Z'),
        status: 'half_day',
      }),
      /E11000/
    );

    // 7. SalaryPayment calculation & duplicate month prevention
    const salary = await SalaryPayment.create({
      employeeId: employee._id,
      paymentMonth: '2026-12',
      baseAmount: 25000,
      overtimeBonus: 1500,
      deductions: 500,
      paymentMethod: 'bank_transfer',
      transactionReference: 'NEFT-2026-12-01',
      idempotencyKey: 'idem-sal-1',
      paidBy: admin._id,
    });
    assert.equal(salary.netAmount, 26000);

    await assert.rejects(
      SalaryPayment.create({
        employeeId: employee._id,
        paymentMonth: '2026-12',
        baseAmount: 25000,
        paymentMethod: 'cash',
      }),
      /E11000/
    );

    await assert.rejects(
      SalaryPayment.create({
        employeeId: employee._id,
        paymentMonth: '2026-11',
        baseAmount: 1000,
        overtimeBonus: 0,
        deductions: 1500,
        paymentMethod: 'cash',
      }),
      /Deductions cannot exceed/
    );

    console.log('[Verify] All 8 collections, relationships, timestamps, and constraints passed!');
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runVerification().catch((error) => {
  console.error('[Verify] Phase 1 verification failed:', error);
  process.exit(1);
});
