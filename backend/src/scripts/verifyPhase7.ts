import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
import {
  Attendance,
  Counter,
  Customer,
  Employee,
  Expense,
  ExpenseCategoryModel,
  Income,
  SalaryPayment,
  SalaryRecord,
  User,
  Work,
} from '../models';

async function runPhase7Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase7_verify`;
  await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  const models = [
    Counter,
    User,
    Customer,
    Work,
    Income,
    ExpenseCategoryModel,
    Expense,
    Employee,
    Attendance,
    SalaryRecord,
    SalaryPayment,
  ];
  for (const model of models) {
    await model.syncIndexes();
  }

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object', 'Server failed to bind');
  const apiBase = `http://127.0.0.1:${address.port}/api`;

  try {
    // 1. Seed & login admin
    await User.create({
      name: 'Phase 7 Admin',
      email: 'phase7@electricalmanager.local',
      passwordHash: 'Password@123',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await fetch(`${apiBase}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phase7@electricalmanager.local',
        password: 'Password@123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const token = ((await loginRes.json()) as { data: { token: string } }).data.token;
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    // Unauthenticated guard check
    const unauthRes = await fetch(`${apiBase}/salaries`);
    assert.equal(unauthRes.status, 401);

    // 2. Employee Management (monthly & daily, update, status toggle)
    const monthlyEmpRes = await fetch(`${apiBase}/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Arjun Menon',
        phone: '9876543001',
        address: 'MG Road, Kochi',
        role: 'senior_electrician',
        salaryType: 'monthly',
        monthlySalary: 30000,
        joiningDate: '2026-01-15',
      }),
    });
    assert.equal(monthlyEmpRes.status, 201);
    const monthlyEmp = ((await monthlyEmpRes.json()) as {
      data: { employee: { _id: string; employeeCode: string; monthlySalary: number } };
    }).data.employee;
    assert.match(monthlyEmp.employeeCode, /^EMP-\d{4}$/);
    assert.equal(monthlyEmp.monthlySalary, 30000);

    const dailyEmpRes = await fetch(`${apiBase}/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Kiran Nair',
        phone: '9876543002',
        address: 'Edappally, Kochi',
        role: 'helper',
        salaryType: 'daily',
        dailyWage: 900,
        joiningDate: '2026-02-01',
      }),
    });
    assert.equal(dailyEmpRes.status, 201);
    const dailyEmp = ((await dailyEmpRes.json()) as {
      data: { employee: { _id: string; dailyWage: number } };
    }).data.employee;
    assert.equal(dailyEmp.dailyWage, 900);

    // Edit employee & toggle active status
    const updateEmpRes = await fetch(`${apiBase}/employees/${monthlyEmp._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ address: 'Kaloor Stadium Road, Kochi' }),
    });
    assert.equal(updateEmpRes.status, 200);

    const statusOffRes = await fetch(`${apiBase}/employees/${dailyEmp._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(statusOffRes.status, 200);

    const statusOnRes = await fetch(`${apiBase}/employees/${dailyEmp._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ isActive: true }),
    });
    assert.equal(statusOnRes.status, 200);

    // Link a Work & Customer to verify Employee Work History
    const cust = await Customer.create({
      name: 'Metro Complex',
      phone: '9888777666',
      address: 'Palarivattom',
      location: 'Kochi',
    });
    await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: cust._id.toString(),
        title: 'Main LT Panel Upgrade',
        description: 'Replace main breaker & busbar',
        locationAddress: 'Metro Complex, Palarivattom',
        assignedEmployeeIds: [monthlyEmp._id, dailyEmp._id],
        laborCharge: 5000,
        otherCharges: 0,
      }),
    });

    // 3. Attendance Management (present, half_day, paid_leave, weekly_off, absent, duplicate block, correction + audit)
    // Use April 2026 (30 days -> 30000 / 30 = 1000/day makes math exact!)
    const month = '2026-04';
    const attEntries = [
      { employeeId: monthlyEmp._id, date: '2026-04-01', status: 'present', overtimeHours: 2 },
      { employeeId: monthlyEmp._id, date: '2026-04-02', status: 'paid_leave' },
      { employeeId: monthlyEmp._id, date: '2026-04-03', status: 'weekly_off' },
      { employeeId: monthlyEmp._id, date: '2026-04-04', status: 'absent' }, // 1 unpaid absent = -1000
      { employeeId: monthlyEmp._id, date: '2026-04-05', status: 'half_day' }, // 0.5 unpaid = -500
      { employeeId: dailyEmp._id, date: '2026-04-01', status: 'present' }, // 1.0 * 900
      { employeeId: dailyEmp._id, date: '2026-04-02', status: 'half_day' }, // 0.5 * 900
      { employeeId: dailyEmp._id, date: '2026-04-03', status: 'absent' }, // 0
    ];

    let firstMonthlyAttId = '';
    for (const entry of attEntries) {
      const res = await fetch(`${apiBase}/attendance`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(entry),
      });
      assert.equal(res.status, 201);
      if (entry.employeeId === monthlyEmp._id && entry.date === '2026-04-01') {
        firstMonthlyAttId = ((await res.json()) as { data: { attendance: { _id: string } } }).data
          .attendance._id;
      }
    }

    // Prevent duplicate attendance for same employee + date
    const dupAttRes = await fetch(`${apiBase}/attendance`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        date: '2026-04-01',
        status: 'absent',
      }),
    });
    assert.equal(dupAttRes.status, 409);

    // Attendance correction with audit history
    const corrRes = await fetch(`${apiBase}/attendance/${firstMonthlyAttId}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'present',
        overtimeHours: 3,
        notes: 'Extra commissioning hour verified',
        reason: 'Site supervisor confirmed 3 OT hours',
      }),
    });
    assert.equal(corrRes.status, 200);
    const corrBody = (await corrRes.json()) as {
      data: { attendance: { overtimeHours: number; auditHistory: Array<{ action: string }> } };
    };
    assert.equal(corrBody.data.attendance.overtimeHours, 3);
    assert.equal(corrBody.data.attendance.auditHistory.length, 2);
    assert.equal(corrBody.data.attendance.auditHistory[1].action, 'corrected');

    // Attendance report check
    const attReportRes = await fetch(`${apiBase}/attendance/reports?month=${month}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(attReportRes.status, 200);
    const attReport = (await attReportRes.json()) as {
      data: { summary: { totalRecords: number; correctionsCount: number } };
    };
    assert.equal(attReport.data.summary.totalRecords, 8);
    assert.equal(attReport.data.summary.correctionsCount, 1);

    // 4. Advance Payment BEFORE month-end salary generation
    const advanceRes = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        paymentMonth: month,
        paymentType: 'advance',
        baseAmount: 5000,
        paymentMethod: 'upi',
        paymentDate: '2026-04-10',
        transactionReference: 'UPI-ADV-7001',
        idempotencyKey: 'idem-adv-1',
        notes: 'Mid-month advance',
      }),
    });
    assert.equal(advanceRes.status, 201);

    // Idempotency replay check (must NOT create duplicate payment or duplicate expense)
    const advanceReplayRes = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        paymentMonth: month,
        paymentType: 'advance',
        baseAmount: 5000,
        paymentMethod: 'upi',
        idempotencyKey: 'idem-adv-1',
      }),
    });
    assert.equal(advanceReplayRes.status, 200);
    const replayData = (await advanceReplayRes.json()) as {
      data: { duplicatePrevented: boolean };
    };
    assert.equal(replayData.data.duplicatePrevented, true);

    // 5. Generate Monthly Salary for monthlyEmp (with OT rate = 200/hr -> 3 * 200 = 600, absent 1d = -1000, half_day 0.5 = -500, total = 30000 + 600 - 1500 = 29100)
    const genMonthlyRes = await fetch(`${apiBase}/salaries/generate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        salaryMonth: month,
        bonusAdjustment: 900,
        penaltyDeduction: 0,
        adjustmentReason: 'Emergency night callout bonus',
        rules: {
          paidLeaveLimit: 2,
          weeklyOffPaid: true,
          halfDayWeight: 0.5,
          absentDeductionMode: 'prorata',
          overtimeHourlyRate: 200,
        },
      }),
    });
    assert.equal(genMonthlyRes.status, 201);
    const genMonthly = ((await genMonthlyRes.json()) as {
      data: {
        salaryRecord: {
          _id: string;
          salaryId: string;
          grossBaseSalary: number;
          overtimePay: number;
          attendanceDeduction: number;
          earnedSalary: number;
          paidAmount: number;
          pendingAmount: number;
          status: string;
        };
      };
    }).data.salaryRecord;

    assert.equal(genMonthly.grossBaseSalary, 30000);
    assert.equal(genMonthly.overtimePay, 600);
    assert.equal(genMonthly.attendanceDeduction, 1500);
    assert.equal(genMonthly.earnedSalary, 30000); // 30000 + 600 + 900 - 1500
    assert.equal(genMonthly.paidAmount, 5000); // Advance automatically reconciled!
    assert.equal(genMonthly.pendingAmount, 25000);
    assert.equal(genMonthly.status, 'partially_paid');

    // Prevent duplicate monthly salary generation
    const dupGenRes = await fetch(`${apiBase}/salaries/generate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        salaryMonth: month,
      }),
    });
    assert.equal(dupGenRes.status, 409);

    // Daily wage salary generation: 1 present + 1 half_day = 1.5 days * 900 = 1350
    const genDailyRes = await fetch(`${apiBase}/salaries/generate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: dailyEmp._id,
        salaryMonth: month,
      }),
    });
    assert.equal(genDailyRes.status, 201);
    const genDaily = ((await genDailyRes.json()) as {
      data: { salaryRecord: { _id: string; earnedSalary: number; pendingAmount: number } };
    }).data.salaryRecord;
    assert.equal(genDaily.earnedSalary, 1350);
    assert.equal(genDaily.pendingAmount, 1350);

    // 6. Partial payment + overpayment block + full settlement + linked expense check
    const overpayRes = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: dailyEmp._id,
        salaryRecordId: genDaily._id,
        paymentMonth: month,
        paymentType: 'partial',
        baseAmount: 2000,
        paymentMethod: 'cash',
      }),
    });
    assert.equal(overpayRes.status, 400);

    const partial1Res = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        salaryRecordId: genMonthly._id,
        paymentMonth: month,
        paymentType: 'partial',
        baseAmount: 10000,
        paymentMethod: 'bank_transfer',
        paymentDate: '2026-04-20',
        transactionReference: 'NEFT-7002',
      }),
    });
    assert.equal(partial1Res.status, 201);

    const partial2Res = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        salaryRecordId: genMonthly._id,
        paymentMonth: month,
        paymentType: 'salary',
        baseAmount: 15000,
        paymentMethod: 'bank_transfer',
        paymentDate: '2026-04-30',
        transactionReference: 'NEFT-7003',
      }),
    });
    assert.equal(partial2Res.status, 201);
    const finalPayment = ((await partial2Res.json()) as {
      data: {
        payment: {
          _id: string;
          receiptNumber: string;
          linkedExpenseId: { _id: string; amount: number };
        };
      };
    }).data.payment;

    // Duplicate full monthly salary ('salary') must fail 409
    const dupFullPayRes = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: monthlyEmp._id,
        paymentMonth: month,
        paymentType: 'salary',
        baseAmount: 1000,
        paymentMethod: 'cash',
      }),
    });
    assert.equal(dupFullPayRes.status, 409);

    // Check Expense & Dashboard NOT double-counting!
    // Add 1 non-salary income (40000 in current year 2026) and 1 operating expense (2000 in 2026)
    await Income.create({
      customerId: cust._id,
      receiptNumber: 'RCP-7999',
      amount: 40000,
      signedAmount: 40000,
      paymentDate: new Date('2026-04-15T10:00:00.000Z'),
      paymentMethod: 'bank_transfer',
      category: 'service_payment',
    });
    await Expense.create({
      title: 'Shop Rent April',
      description: 'Monthly rent',
      category: 'shop_rent',
      categoryName: 'Shop rent',
      amount: 2000,
      expenseDate: new Date('2026-04-05T10:00:00.000Z'),
      paymentMethod: 'cash',
    });

    const expensesInDb = await Expense.find({ isArchived: { $ne: true } }).lean();
    const salaryExpensesInDb = expensesInDb.filter((e) => e.isSalaryPayment === true);
    assert.equal(salaryExpensesInDb.length, 3); // 5000 + 10000 + 15000 recorded ONCE each in Expense!
    const totalExpenseCollectionSum = expensesInDb.reduce((sum, e) => sum + e.amount, 0);
    assert.equal(totalExpenseCollectionSum, 32000); // 2000 operating + 30000 salary payouts (no double counting!)

    const dashRes = await fetch(`${apiBase}/v1/dashboard/summary?year=2026`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dashRes.status, 200);
    const dashData = ((await dashRes.json()) as {
      data: {
        stats: {
          yearlyIncome: number;
          yearlyExpenses: number;
          yearlySalariesPaid: number;
          netProfit: number;
        };
      };
    }).data.stats;

    assert.equal(dashData.yearlyIncome, 40000);
    assert.equal(dashData.yearlyExpenses, 2000); // Operating expenses exclude linked salary expenses
    assert.equal(dashData.yearlySalariesPaid, 30000); // Salaries paid from SalaryPayment
    assert.equal(dashData.netProfit, 8000); // 40000 - (2000 + 30000) = 8000 (NOT 40000 - 62000!)

    // 7. Printable PDF Salary Receipt
    const receiptJsonRes = await fetch(`${apiBase}/salaries/payments/${finalPayment._id}/receipt`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(receiptJsonRes.status, 200);
    const receiptJson = (await receiptJsonRes.json()) as {
      data: {
        receipt: {
          financials: {
            earnedSalary: number;
            previousPayments: number;
            currentPayment: number;
            remainingBalance: number;
          };
        };
      };
    };
    assert.equal(receiptJson.data.receipt.financials.earnedSalary, 30000);
    assert.equal(receiptJson.data.receipt.financials.previousPayments, 15000);
    assert.equal(receiptJson.data.receipt.financials.currentPayment, 15000);
    assert.equal(receiptJson.data.receipt.financials.remainingBalance, 0);

    const receiptPdfRes = await fetch(
      `${apiBase}/salaries/payments/${finalPayment._id}/receipt/pdf`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(receiptPdfRes.status, 200);
    assert.equal(receiptPdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await receiptPdfRes.arrayBuffer());
    assert.ok(pdfBuf.subarray(0, 5).toString('utf8') === '%PDF-');

    // 8. Salary Reports & Employee Profile
    const salRepRes = await fetch(`${apiBase}/salaries/reports?year=2026`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(salRepRes.status, 200);
    const salRep = (await salRepRes.json()) as {
      data: {
        summary: {
          totalEarned: number;
          totalPaid: number;
          totalAdvances: number;
          totalOutstanding: number;
        };
        advanceReport: { count: number; totalAdvances: number };
      };
    };
    assert.equal(salRep.data.summary.totalEarned, 31350); // 30000 + 1350
    assert.equal(salRep.data.summary.totalPaid, 30000);
    assert.equal(salRep.data.summary.totalAdvances, 5000);
    assert.equal(salRep.data.summary.totalOutstanding, 1350);
    assert.equal(salRep.data.advanceReport.count, 1);

    const profileRes = await fetch(`${apiBase}/employees/${monthlyEmp._id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(profileRes.status, 200);
    const profileData = (await profileRes.json()) as {
      data: {
        workSummary: { totalWorks: number };
        attendanceSummary: { totalRecords: number };
        salarySummary: { totalPaidSalary: number; pendingSalary: number };
      };
    };
    assert.equal(profileData.data.workSummary.totalWorks, 1);
    assert.equal(profileData.data.attendanceSummary.totalRecords, 5);
    assert.equal(profileData.data.salarySummary.totalPaidSalary, 30000);

    // 9. Cancel Salary Payment -> archives linked expense & updates SalaryRecord
    const cancelRes = await fetch(`${apiBase}/salaries/payments/${finalPayment._id}/cancel`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ reason: 'Entered against wrong voucher batch' }),
    });
    assert.equal(cancelRes.status, 200);

    const updatedRecord = await SalaryRecord.findById(genMonthly._id).lean();
    assert.equal(updatedRecord?.paidAmount, 15000);
    assert.equal(updatedRecord?.pendingAmount, 15000);
    assert.equal(updatedRecord?.status, 'partially_paid');

    const cancelledLinkedExp = await Expense.findById(finalPayment.linkedExpenseId._id).lean();
    assert.equal(cancelledLinkedExp?.isArchived, true);

    console.log(
      '[Verify Phase 7] Employee profiles, attendance & audit corrections, payroll generation, advances, linked expenses (zero double-counting), PDF vouchers & reports passed!'
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase7Verification().catch((error) => {
  console.error('[Verify Phase 7] Failed:', error);
  process.exit(1);
});
