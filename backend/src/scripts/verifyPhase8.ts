import assert from 'node:assert/strict';
import http from 'node:http';
import ExcelJS from 'exceljs';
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
import { getIstCalendarParts, istStartOfDayUtc } from '../utils/istDate';

async function runPhase8Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase8_verify`;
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
    await User.create({
      name: 'Phase 8 Admin',
      email: 'phase8@electricalmanager.local',
      passwordHash: 'Password@123',
      role: 'admin',
      isActive: true,
    });

    const unauthRes = await fetch(`${apiBase}/reports/overview`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${apiBase}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phase8@electricalmanager.local',
        password: 'Password@123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const token = ((await loginRes.json()) as { data: { token: string } }).data.token;
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const istToday = getIstCalendarParts();
    const todayIstMorning = new Date(
      istStartOfDayUtc(istToday.year, istToday.month, istToday.day).getTime() + 9 * 3600 * 1000
    );
    const istMidnightUtc = istStartOfDayUtc(istToday.year, istToday.month, istToday.day);
    const justBeforeIstMidnightUtc = new Date(istMidnightUtc.getTime() - 60 * 1000);
    const prevYearIstDate = new Date(
      istStartOfDayUtc(istToday.year - 1, 6, 15).getTime() + 10 * 3600 * 1000
    );

    // 1. Seed customers & works (one fully unpaid job + one partially paid with refund)
    const cust = await Customer.create({
      name: 'Apex Builders',
      phone: '9876500111',
      address: 'Marine Drive',
      location: 'Kochi',
    });

    const unpaidWorkRes = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: cust._id.toString(),
        title: 'Unpaid Transformer Inspection',
        description: 'Testing unpaid bill exclusion from income',
        locationAddress: 'Apex Tower 1',
        laborCharge: 10000,
        otherCharges: 0,
      }),
    });
    assert.equal(unpaidWorkRes.status, 201);

    const activeWorkRes = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: cust._id.toString(),
        title: '3-Phase Subpanel Installation',
        description: 'Partial payment + refund test',
        locationAddress: 'Apex Tower 2',
        laborCharge: 20000,
        otherCharges: 0,
      }),
    });
    assert.equal(activeWorkRes.status, 201);
    const activeWork = ((await activeWorkRes.json()) as { data: { work: { _id: string } } }).data
      .work;

    // Receive 12,000 today IST, then issue 2,000 refund today IST -> net income = 10,000
    const payRes = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: cust._id.toString(),
        workId: activeWork._id,
        amount: 12000,
        paymentDate: todayIstMorning.toISOString(),
        paymentMethod: 'upi',
        transactionReference: 'UPI-PH8-1',
      }),
    });
    assert.equal(payRes.status, 201);
    const payId = ((await payRes.json()) as { data: { payment: { _id: string } } }).data.payment._id;

    const refundRes = await fetch(`${apiBase}/income/${payId}/refund`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        amount: 2000,
        refundDate: todayIstMorning.toISOString(),
        paymentMethod: 'upi',
        reason: 'Adjusted conduit discount refund',
      }),
    });
    assert.equal(refundRes.status, 201);

    // 2. Seed operating expenses (3000 today IST, 1500 prev year IST, 999 archived ignored, plus 500 just before IST midnight NOT counted in today)
    await Expense.create([
      {
        title: 'Switchgear Spares',
        category: 'electrical_materials',
        amount: 3000,
        expenseDate: todayIstMorning,
        paymentMethod: 'cash',
      },
      {
        title: 'Previous Year Ladders',
        category: 'tools_and_equipment',
        amount: 1500,
        expenseDate: prevYearIstDate,
        paymentMethod: 'bank_transfer',
      },
      {
        title: 'Yesterday Late Night Fuel (Before IST Midnight)',
        category: 'petrol_and_transportation',
        amount: 500,
        expenseDate: justBeforeIstMidnightUtc,
        paymentMethod: 'cash',
      },
      {
        title: 'Archived Test Expense',
        category: 'maintenance',
        amount: 999,
        expenseDate: todayIstMorning,
        paymentMethod: 'cash',
        isArchived: true,
      },
    ]);

    // 3. Employee + SalaryRecord (earned 15,000) + SalaryPayment (6,000 today IST -> creates linked Expense, must NOT double-count!)
    const empRes = await fetch(`${apiBase}/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Suresh Pillai',
        phone: '9876500222',
        role: 'electrician',
        salaryType: 'monthly',
        monthlySalary: 15000,
      }),
    });
    assert.equal(empRes.status, 201);
    const emp = ((await empRes.json()) as { data: { employee: { _id: string } } }).data.employee;

    const genSalRes = await fetch(`${apiBase}/salaries/generate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: emp._id,
        salaryMonth: istToday.monthStr,
      }),
    });
    assert.equal(genSalRes.status, 201);

    const salPayRes = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: emp._id,
        paymentMonth: istToday.monthStr,
        paymentType: 'partial',
        baseAmount: 6000,
        paymentDate: todayIstMorning.toISOString(),
        paymentMethod: 'bank_transfer',
        transactionReference: 'NEFT-PH8-SAL-1',
      }),
    });
    assert.equal(salPayRes.status, 201);

    // 4. Verify `preset=today` (IST exact boundary + zero double counting)
    const todayRepRes = await fetch(`${apiBase}/reports/overview?preset=today`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(todayRepRes.status, 200);
    const todayRep = ((await todayRepRes.json()) as {
      data: {
        timezone: string;
        dashboard: {
          totalIncomeReceived: number;
          totalRefunds: number;
          totalBusinessExpenses: number;
          employeeSalaryExpenses: number;
          totalExpenses: number;
          netProfit: number;
          pendingCustomerPayments: number;
          pendingEmployeeSalaries: number;
          totalRepairJobs: number;
        };
        customerPendingReport: {
          totalPending: number;
          items: Array<{ totalBill: number; totalPaymentsReceived: number; pendingAmount: number }>;
        };
        employeeSalaryReport: {
          totalEarned: number;
          totalPaid: number;
          totalPending: number;
        };
      };
    }).data;

    assert.equal(todayRep.timezone, 'Asia/Kolkata');
    assert.equal(todayRep.dashboard.totalIncomeReceived, 10000); // 12000 - 2000 refund (unpaid 10k NOT counted!)
    assert.equal(todayRep.dashboard.totalRefunds, 2000);
    assert.equal(todayRep.dashboard.totalBusinessExpenses, 3000); // 500 pre-IST midnight & 999 archived excluded
    assert.equal(todayRep.dashboard.employeeSalaryExpenses, 6000);
    assert.equal(todayRep.dashboard.totalExpenses, 9000); // NOT 15000! No double counting!
    assert.equal(todayRep.dashboard.netProfit, 1000); // 10000 - 9000
    assert.equal(todayRep.dashboard.pendingCustomerPayments, 20000); // (10000 + 20000) - 10000
    assert.equal(todayRep.dashboard.pendingEmployeeSalaries, 9000); // 15000 earned - 6000 paid
    assert.equal(todayRep.dashboard.totalRepairJobs, 2);
    assert.equal(todayRep.customerPendingReport.items[0].totalBill, 30000);
    assert.equal(todayRep.customerPendingReport.items[0].totalPaymentsReceived, 10000);
    assert.equal(todayRep.customerPendingReport.items[0].pendingAmount, 20000);

    // 5. Verify date presets (`this_week`, `this_month`, `previous_month`, `this_year`, `previous_year`, `custom`)
    for (const preset of ['this_week', 'this_month', 'previous_month', 'this_year', 'previous_year']) {
      const r = await fetch(`${apiBase}/reports/overview?preset=${preset}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(r.status, 200);
    }

    const prevYearRes = await fetch(`${apiBase}/reports/overview?preset=previous_year`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const prevYearRep = ((await prevYearRes.json()) as {
      data: { dashboard: { totalBusinessExpenses: number; netProfit: number } };
    }).data;
    assert.equal(prevYearRep.dashboard.totalBusinessExpenses, 1500);
    assert.equal(prevYearRep.dashboard.netProfit, -1500);

    const customRes = await fetch(
      `${apiBase}/reports/overview?preset=custom&startDate=${istToday.isoDate}&endDate=${istToday.isoDate}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(customRes.status, 200);
    const customRep = ((await customRes.json()) as {
      data: { dashboard: { totalIncomeReceived: number; totalExpenses: number } };
    }).data;
    assert.equal(customRep.dashboard.totalIncomeReceived, 10000);
    assert.equal(customRep.dashboard.totalExpenses, 9000);

    // 6. Verify Monthly & Yearly PDF Exports
    const monthlyPdfRes = await fetch(
      `${apiBase}/reports/export/monthly/pdf?month=${istToday.monthStr}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(monthlyPdfRes.status, 200);
    assert.equal(monthlyPdfRes.headers.get('content-type'), 'application/pdf');
    const mPdfBuf = Buffer.from(await monthlyPdfRes.arrayBuffer());
    assert.equal(mPdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');

    const yearlyPdfRes = await fetch(
      `${apiBase}/reports/export/yearly/pdf?year=${istToday.year}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(yearlyPdfRes.status, 200);
    assert.equal(yearlyPdfRes.headers.get('content-type'), 'application/pdf');
    const yPdfBuf = Buffer.from(await yearlyPdfRes.arrayBuffer());
    assert.equal(yPdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');

    // 7. Verify all 4 Excel Exports and parse workbook contents with ExcelJS!
    const excelEndpoints = [
      { url: `${apiBase}/reports/export/income/excel?preset=today`, expectedSheet: 'Income Report', checkTotalCol: 8, expectedTotal: 10000 },
      { url: `${apiBase}/reports/export/expenses/excel?preset=today`, expectedSheet: 'Expense Report', checkTotalCol: 8, expectedTotal: 9000 },
      { url: `${apiBase}/reports/export/salaries/excel?preset=this_month&month=${istToday.monthStr}`, expectedSheet: 'Employee Salary Summary', checkTotalCol: 6, expectedTotal: 6000 },
      { url: `${apiBase}/reports/export/customer-pending/excel`, expectedSheet: 'Customer Pending Report', checkTotalCol: 8, expectedTotal: 20000 },
    ];

    for (const item of excelEndpoints) {
      const res = await fetch(item.url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 200);
      assert.equal(
        res.headers.get('content-type'),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      const buf = Buffer.from(await res.arrayBuffer());
      assert.equal(buf.subarray(0, 2).toString('utf8'), 'PK');

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
      const sheet = wb.getWorksheet(item.expectedSheet);
      assert.ok(sheet, `Missing worksheet ${item.expectedSheet}`);
      const lastRow = sheet.getRow(sheet.rowCount);
      assert.equal(lastRow.getCell(item.checkTotalCol).value, item.expectedTotal);
    }

    console.log(
      '[Verify Phase 8] IST boundaries, P&L calculations, unpaid bill exclusion, non-duplicated salary expenses, customer pending, and PDF/Excel exports passed!'
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase8Verification().catch((error) => {
  console.error('[Verify Phase 8] Failed:', error);
  process.exit(1);
});
