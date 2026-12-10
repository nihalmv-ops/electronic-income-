import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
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

async function runPhase2Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase2_verify`;
  await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  const models = [User, Customer, Work, Income, Expense, Employee, Attendance, SalaryPayment];
  for (const model of models) {
    await model.syncIndexes();
  }

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  try {
    // 0. Admin Signup flow (multiple users can register and share the same workspace; duplicate email blocked)
    const preStatusRes = await fetch(`${baseUrl}/auth/signup-status`);
    assert.equal(preStatusRes.status, 200);
    const preStatus = (await preStatusRes.json()) as {
      data: { adminExists: boolean; allowSignup: boolean };
    };
    assert.equal(preStatus.data.adminExists, false);
    assert.equal(preStatus.data.allowSignup, true);

    const signupRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Verify Admin',
        email: 'verify-admin@electricalservice.local',
        password: 'VerifyPass#2026',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupBody = (await signupRes.json()) as { data: { admin: { id: string } } };

    const postStatusRes = await fetch(`${baseUrl}/auth/signup-status`);
    assert.equal(postStatusRes.status, 200);
    const postStatus = (await postStatusRes.json()) as {
      data: { adminExists: boolean; allowSignup: boolean };
    };
    assert.equal(postStatus.data.adminExists, true);
    assert.equal(postStatus.data.allowSignup, true);

    const secondSignupRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Second Team Admin',
        email: 'second@electricalservice.local',
        password: 'AnotherPass#2026',
      }),
    });
    assert.equal(secondSignupRes.status, 201);

    const dupEmailSignupRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Email Admin',
        email: 'verify-admin@electricalservice.local',
        password: 'AnotherPass#2026',
      }),
    });
    assert.equal(dupEmailSignupRes.status, 409);

    const admin = await User.findById(signupBody.data.admin.id).orFail();

    // 1. Protected endpoints reject unauthenticated requests
    const unauthDash = await fetch(`${baseUrl}/dashboard/summary`);
    assert.equal(unauthDash.status, 401);

    const unauthMe = await fetch(`${baseUrl}/auth/me`);
    assert.equal(unauthMe.status, 401);

    // 2. Wrong password rejected
    const badLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'verify-admin@electricalservice.local',
        password: 'WrongPassword123',
      }),
    });
    assert.equal(badLogin.status, 401);

    // 3. Valid login sets HttpOnly cookie & returns JWT
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'verify-admin@electricalservice.local',
        password: 'VerifyPass#2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    const setCookieHeader = loginRes.headers.get('set-cookie') || '';
    assert(setCookieHeader.includes(`${env.COOKIE_NAME}=`), 'Expected HttpOnly auth cookie');
    assert(setCookieHeader.toLowerCase().includes('httponly'), 'Expected HttpOnly flag');
    const cookiePair = setCookieHeader.split(';')[0];

    const loginBody = (await loginRes.json()) as {
      success: boolean;
      data: { token: string; admin: { email: string } };
    };
    assert.equal(loginBody.success, true);
    assert.equal(loginBody.data.admin.email, 'verify-admin@electricalservice.local');
    const token = loginBody.data.token;

    // 4. Cookie-based /auth/me works
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meRes.status, 200);

    // 5. Insert real MongoDB business records and verify dashboard calculations
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthStr = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0);
    const lastYearDate = new Date(currentYear - 1, 5, 15, 12, 0, 0);

    const customer1 = await Customer.create({
      name: 'Anita Desai',
      phone: '+91-9000011111',
      address: '21 Park Street',
      createdBy: admin._id,
    });
    const customer2 = await Customer.create({
      name: 'Vikram Patel',
      phone: '+91-9000022222',
      address: '88 Lake Road',
      createdBy: admin._id,
    });

    const monthlyEmp = await Employee.create({
      employeeCode: 'EMP-M1',
      name: 'Ramesh Nair',
      phone: '+91-9111100001',
      role: 'senior_electrician',
      salaryType: 'monthly',
      baseSalary: 20000,
      createdBy: admin._id,
    });
    const dailyEmp = await Employee.create({
      employeeCode: 'EMP-D1',
      name: 'Kiran Rao',
      phone: '+91-9111100002',
      role: 'helper',
      salaryType: 'daily',
      baseSalary: 800,
      createdBy: admin._id,
    });

    // Attendance for daily employee in current month: 2 present + 1 half_day = 2.5 days -> 2000 pending
    await Attendance.create([
      {
        employeeId: dailyEmp._id,
        date: new Date(Date.UTC(currentYear, now.getMonth(), 1)),
        status: 'present',
        markedBy: admin._id,
      },
      {
        employeeId: dailyEmp._id,
        date: new Date(Date.UTC(currentYear, now.getMonth(), 2)),
        status: 'present',
        markedBy: admin._id,
      },
      {
        employeeId: dailyEmp._id,
        date: new Date(Date.UTC(currentYear, now.getMonth(), 3)),
        status: 'half_day',
        markedBy: admin._id,
      },
    ]);

    const work1 = await Work.create({
      workNumber: 'WRK-101',
      customerId: customer1._id,
      assignedEmployeeIds: [monthlyEmp._id],
      title: 'Three-Phase Panel Repair',
      locationAddress: '21 Park Street',
      status: 'completed',
      laborCharge: 2000,
      materialCost: 1000,
      discount: 0,
      paidAmount: 2000, // 1000 pending
      createdBy: admin._id,
    });
    await Work.create({
      workNumber: 'WRK-102',
      customerId: customer2._id,
      assignedEmployeeIds: [dailyEmp._id],
      title: 'Inverter Wiring Setup',
      locationAddress: '88 Lake Road',
      status: 'in_progress',
      laborCharge: 1500,
      materialCost: 0,
      discount: 0,
      paidAmount: 0, // 1500 pending
      createdBy: admin._id,
    });

    await Income.create([
      {
        receiptNumber: 'RCP-101',
        workId: work1._id,
        customerId: customer1._id,
        amount: 2000,
        paymentDate: todayDate,
        paymentMethod: 'upi',
        recordedBy: admin._id,
      },
      {
        receiptNumber: 'RCP-100',
        customerId: customer2._id,
        amount: 5000,
        paymentDate: lastYearDate,
        paymentMethod: 'cash',
        recordedBy: admin._id,
      },
    ]);

    await Expense.create([
      {
        title: 'Copper Cables',
        category: 'materials',
        amount: 500,
        expenseDate: todayDate,
        paymentMethod: 'cash',
        recordedBy: admin._id,
      },
      {
        title: 'Old Toolset',
        category: 'tools',
        amount: 1000,
        expenseDate: lastYearDate,
        paymentMethod: 'cash',
        recordedBy: admin._id,
      },
    ]);

    // Pay monthly employee this month -> only daily employee remains pending (2000)
    await SalaryPayment.create({
      employeeId: monthlyEmp._id,
      paymentMonth: currentMonthStr,
      baseAmount: 1000,
      overtimeBonus: 0,
      deductions: 0,
      paymentDate: todayDate,
      paymentMethod: 'bank_transfer',
      paidBy: admin._id,
    });

    const dashRes = await fetch(`${baseUrl}/dashboard/summary?year=${currentYear}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(dashRes.status, 200);
    const dashBody = (await dashRes.json()) as {
      success: boolean;
      data: {
        stats: {
          todayIncome: number;
          todayExpenses: number;
          monthlyIncome: number;
          monthlyExpenses: number;
          yearlyIncome: number;
          yearlyExpenses: number;
          yearlySalariesPaid: number;
          pendingCustomerPayments: number;
          employeeSalaryPending: number;
          totalCompletedWorks: number;
          totalWorks: number;
          netProfit: number;
        };
        charts: {
          monthly: Array<{ month: number; income: number; totalExpensesWithSalaries: number; profit: number }>;
          yearly: Array<{ year: number; income: number; totalExpensesWithSalaries: number; profit: number }>;
        };
        recentActivity: {
          customers: unknown[];
          works: unknown[];
          payments: unknown[];
          expenses: unknown[];
        };
      };
    };

    const s = dashBody.data.stats;
    assert.equal(s.todayIncome, 2000);
    assert.equal(s.todayExpenses, 500);
    assert.equal(s.monthlyIncome, 2000);
    assert.equal(s.monthlyExpenses, 500);
    assert.equal(s.yearlyIncome, 2000);
    assert.equal(s.yearlyExpenses, 500);
    assert.equal(s.yearlySalariesPaid, 1000);
    assert.equal(s.pendingCustomerPayments, 2500);
    assert.equal(s.employeeSalaryPending, 2000);
    assert.equal(s.totalCompletedWorks, 1);
    assert.equal(s.totalWorks, 2);
    // Net Profit = 2000 (yearly income) - 500 (yearly expenses) - 1000 (yearly salaries) = 500
    assert.equal(s.netProfit, 500);

    const currentMonthPoint = dashBody.data.charts.monthly[now.getMonth()];
    assert.equal(currentMonthPoint.income, 2000);
    assert.equal(currentMonthPoint.totalExpensesWithSalaries, 1500);
    assert.equal(currentMonthPoint.profit, 500);

    const prevYearPoint = dashBody.data.charts.yearly.find((y) => y.year === currentYear - 1);
    assert.ok(prevYearPoint);
    assert.equal(prevYearPoint.income, 5000);
    assert.equal(prevYearPoint.totalExpensesWithSalaries, 1000);
    assert.equal(prevYearPoint.profit, 4000);

    assert.equal(dashBody.data.recentActivity.customers.length, 2);
    assert.equal(dashBody.data.recentActivity.works.length, 2);
    assert.equal(dashBody.data.recentActivity.payments.length, 2);
    assert.equal(dashBody.data.recentActivity.expenses.length, 2);

    // 6. Forgot password + Reset password + token invalidation
    const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'verify-admin@electricalservice.local' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotBody = (await forgotRes.json()) as { data: { devResetToken?: string } };
    assert.ok(forgotBody.data.devResetToken);

    const resetRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: forgotBody.data.devResetToken,
        newPassword: 'NewStrongPass#2026',
      }),
    });
    assert.equal(resetRes.status, 200);

    // Previous JWT must now be rejected because tokenVersion incremented
    const staleRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(staleRes.status, 401);

    // Login with new password succeeds
    const reLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'verify-admin@electricalservice.local',
        password: 'NewStrongPass#2026',
      }),
    });
    assert.equal(reLoginRes.status, 200);

    // Logout succeeds and clears cookie
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, { method: 'POST' });
    assert.equal(logoutRes.status, 200);
    assert((logoutRes.headers.get('set-cookie') || '').includes(`${env.COOKIE_NAME}=;`));

    console.log('[Verify Phase 2] Auth, protected routes, reset flow, and dashboard calculations passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase2Verification().catch((error) => {
  console.error('[Verify Phase 2] Failed:', error);
  process.exit(1);
});
