import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
import { Counter, Customer, Employee, Income, User, Work } from '../models';

async function runPhase4Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase4_verify`;
  await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  const models = [Counter, User, Customer, Employee, Work, Income];
  for (const model of models) {
    await model.syncIndexes();
  }

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const apiBase = `http://127.0.0.1:${address.port}/api`;

  try {
    const admin = await User.create({
      name: 'Phase4 Admin',
      email: 'phase4-admin@electricalservice.local',
      passwordHash: 'VerifyPass#2026',
    });

    // 1. Auth guard
    const unauthRes = await fetch(`${apiBase}/works`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phase4-admin@electricalservice.local',
        password: 'VerifyPass#2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    const {
      data: { token },
    } = (await loginRes.json()) as { data: { token: string } };
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 2. Create customer & 2 employees reusing existing models
    const custRes = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Kiran Electronics Hub',
        phone: '+91 9847001122',
        address: '42 Industrial Estate',
        location: 'Kozhikode',
      }),
    });
    assert.equal(custRes.status, 201);
    const {
      data: { customer },
    } = (await custRes.json()) as { data: { customer: { _id: string } } };

    const emp1Res = await fetch(`${apiBase}/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Manoj Electrician',
        phone: '9847111111',
        role: 'senior_electrician',
        salaryType: 'monthly',
        baseSalary: 22000,
      }),
    });
    assert.equal(emp1Res.status, 201);
    const emp1 = ((await emp1Res.json()) as { data: { employee: { _id: string; employeeCode: string } } }).data.employee;
    assert.equal(emp1.employeeCode, 'EMP-0001');

    const emp2Res = await fetch(`${apiBase}/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Deepak Helper',
        phone: '9847222222',
        role: 'helper',
        salaryType: 'daily',
        baseSalary: 750,
      }),
    });
    assert.equal(emp2Res.status, 201);
    const emp2 = ((await emp2Res.json()) as { data: { employee: { _id: string; employeeCode: string } } }).data.employee;
    assert.equal(emp2.employeeCode, 'EMP-0002');

    // 3. Reject invalid discount > gross total
    const badWorkRes = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        title: 'Invalid Discount Job',
        locationAddress: '42 Industrial Estate',
        laborCharge: 500,
        otherCharges: 100,
        discount: 700,
      }),
    });
    assert.equal(badWorkRes.status, 400);

    // 4. Create Work with multiple materials & financial calculation
    const scheduledStr = '2026-12-10';
    const work1Res = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        title: 'Three-Phase Distribution Panel Upgrade',
        description: 'Replace main MCCB and balance three-phase load lines',
        serviceType: 'panel_upgrade',
        locationAddress: '42 Industrial Estate',
        priority: 'high',
        scheduledDate: scheduledStr,
        assignedEmployeeIds: [emp1._id],
        materials: [
          { name: '63A MCCB Switch', quantity: 2, unitCost: 300, customerCharge: 900 },
          { name: '4mm Copper Cable', quantity: 4, unitCost: 150, customerCharge: 1000 },
        ],
        laborCharge: 1500,
        otherCharges: 250,
        discount: 150,
      }),
    });
    assert.equal(work1Res.status, 201);
    const work1Body = (await work1Res.json()) as {
      data: {
        work: {
          _id: string;
          workNumber: string;
          status: string;
          materialCost: number;
          materialCustomerCharge: number;
          totalAmount: number;
          paidAmount: number;
          balanceAmount: number;
          paymentStatus: string;
          assignmentHistory: Array<{ isActive: boolean }>;
        };
      };
    };
    const work1 = work1Body.data.work;
    assert.equal(work1.workNumber, 'WRK-0001');
    assert.equal(work1.status, 'assigned'); // Auto-assigned because emp1 was provided
    assert.equal(work1.materialCost, 1200);
    assert.equal(work1.materialCustomerCharge, 1900);
    assert.equal(work1.totalAmount, 3500); // 1900 + 1500 + 250 - 150
    assert.equal(work1.paidAmount, 0); // Must NOT auto-record bill as income
    assert.equal(work1.balanceAmount, 3500);
    assert.equal(work1.paymentStatus, 'unpaid');
    assert.equal(work1.assignmentHistory.length, 1);
    assert.equal(await Income.countDocuments(), 0);

    // 5. Reassign employees -> check assignmentHistory & employee work history
    const reassignRes = await fetch(`${apiBase}/works/${work1._id}/employees`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        employeeIds: [emp2._id],
        notes: 'Handed over to Deepak for cabling',
      }),
    });
    assert.equal(reassignRes.status, 200);
    const reassignBody = (await reassignRes.json()) as {
      data: {
        work: {
          assignedEmployeeIds: Array<{ _id: string }>;
          assignmentHistory: Array<{
            employeeId: { _id: string };
            isActive: boolean;
            unassignedAt?: string;
          }>;
        };
      };
    };
    assert.equal(reassignBody.data.work.assignedEmployeeIds.length, 1);
    assert.equal(reassignBody.data.work.assignedEmployeeIds[0]._id, emp2._id);
    assert.equal(reassignBody.data.work.assignmentHistory.length, 2);
    const emp1Log = reassignBody.data.work.assignmentHistory.find(
      (h) => h.employeeId._id === emp1._id
    );
    assert.equal(emp1Log?.isActive, false);
    assert.ok(emp1Log?.unassignedAt);

    const empHistoryRes = await fetch(`${apiBase}/employees/${emp1._id}/works`, {
      headers: authHeaders,
    });
    assert.equal(empHistoryRes.status, 200);
    const empHistoryBody = (await empHistoryRes.json()) as {
      data: { works: Array<{ workNumber: string; isCurrentlyAssigned: boolean }> };
    };
    assert.equal(empHistoryBody.data.works.length, 1);
    assert.equal(empHistoryBody.data.works[0].isCurrentlyAssigned, false);

    // 6. Status transitions & date tracking
    const badDatesStatus = await fetch(`${apiBase}/works/${work1._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'completed',
        actualStartDate: '2026-12-10T10:00:00.000Z',
        completedDate: '2026-12-09T10:00:00.000Z',
      }),
    });
    assert.equal(badDatesStatus.status, 400);

    const startStatusRes = await fetch(`${apiBase}/works/${work1._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'in_progress',
        actualStartDate: '2026-12-10T09:00:00.000Z',
      }),
    });
    assert.equal(startStatusRes.status, 200);

    const completeStatusRes = await fetch(`${apiBase}/works/${work1._id}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'completed',
        completedDate: '2026-12-12T17:00:00.000Z',
      }),
    });
    assert.equal(completeStatusRes.status, 200);
    const completedBody = (await completeStatusRes.json()) as {
      data: { work: { status: string; workingDays: number } };
    };
    assert.equal(completedBody.data.work.status, 'completed');
    assert.ok(completedBody.data.work.workingDays >= 2);

    // 7. Create a second work (unpaid, status new) and test filters
    const work2Res = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        title: 'Emergency Socket Replacement',
        locationAddress: '42 Industrial Estate',
        laborCharge: 400,
        otherCharges: 0,
      }),
    });
    assert.equal(work2Res.status, 201);
    const work2 = ((await work2Res.json()) as { data: { work: { _id: string; status: string } } }).data.work;
    assert.equal(work2.status, 'new');

    // Simulate separate payment recorded on work1
    await Income.create({
      receiptNumber: 'RCP-401',
      workId: work1._id,
      customerId: customer._id,
      amount: 1500,
      paymentMethod: 'upi',
      recordedBy: admin._id,
    });
    await Work.findByIdAndUpdate(work1._id, { paidAmount: 1500, paymentStatus: 'partial' });

    // Protect financial data: cannot lower totalAmount below paidAmount (1500), and cannot delete paid work
    const lowerTotalRes = await fetch(`${apiBase}/works/${work1._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        materials: [],
        materialCost: 0,
        materialCustomerCharge: 0,
        laborCharge: 500,
        otherCharges: 0,
        discount: 0,
      }),
    });
    assert.equal(lowerTotalRes.status, 400);

    const deletePaidRes = await fetch(`${apiBase}/works/${work1._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(deletePaidRes.status, 409);

    // Detailed work history endpoint
    const historyRes = await fetch(`${apiBase}/works/${work1._id}/history`, {
      headers: authHeaders,
    });
    assert.equal(historyRes.status, 200);
    const historyBody = (await historyRes.json()) as {
      data: {
        work: { balanceAmount: number; paymentStatus: string };
        payments: Array<{ receiptNumber: string; amount: number }>;
      };
    };
    assert.equal(historyBody.data.work.balanceAmount, 2000);
    assert.equal(historyBody.data.work.paymentStatus, 'partial');
    assert.equal(historyBody.data.payments.length, 1);
    assert.equal(historyBody.data.payments[0].receiptNumber, 'RCP-401');

    // Per-work profit calculation endpoint (GET /api/works/:id/profit)
    const profitRes = await fetch(`${apiBase}/works/${work1._id}/profit`, {
      headers: authHeaders,
    });
    assert.equal(profitRes.status, 200);
    const profitBody = (await profitRes.json()) as {
      data: {
        profit: {
          totalCustomerBill: number;
          cashReceived: number;
          effectiveMaterialCost: number;
          billedProfit: number;
          realizedProfit: number;
        };
      };
    };
    assert.equal(profitBody.data.profit.totalCustomerBill, 3500);
    assert.equal(profitBody.data.profit.cashReceived, 1500);
    assert.equal(profitBody.data.profit.billedProfit, 3500 - profitBody.data.profit.effectiveMaterialCost);
    assert.equal(profitBody.data.profit.realizedProfit, 1500 - profitBody.data.profit.effectiveMaterialCost);

    // Filters: date, customer, employee, status, pendingPaymentsOnly, completedOnly
    const byDateRes = await fetch(
      `${apiBase}/works?date=${scheduledStr}&dateField=scheduled`,
      { headers: authHeaders }
    );
    assert.equal(((await byDateRes.json()) as { data: { items: unknown[] } }).data.items.length, 1);

    const byCustomerRes = await fetch(`${apiBase}/works?customerId=${customer._id}`, {
      headers: authHeaders,
    });
    assert.equal(((await byCustomerRes.json()) as { data: { items: unknown[] } }).data.items.length, 2);

    const byEmployeeRes = await fetch(`${apiBase}/works?employeeId=${emp2._id}`, {
      headers: authHeaders,
    });
    assert.equal(((await byEmployeeRes.json()) as { data: { items: unknown[] } }).data.items.length, 1);

    const byCompletedRes = await fetch(`${apiBase}/works?completedOnly=true`, {
      headers: authHeaders,
    });
    assert.equal(((await byCompletedRes.json()) as { data: { items: unknown[] } }).data.items.length, 1);

    const byPendingRes = await fetch(`${apiBase}/works?pendingPaymentsOnly=true`, {
      headers: authHeaders,
    });
    assert.equal(((await byPendingRes.json()) as { data: { items: unknown[] } }).data.items.length, 2);

    // Deleting unpaid work2 succeeds
    const deleteUnpaidRes = await fetch(`${apiBase}/works/${work2._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(deleteUnpaidRes.status, 200);

    // Quick Client Work completion (client, work, date, place, received money, expense -> total profit)
    const quickRes = await fetch(`${apiBase}/works/quick-complete`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        newCustomer: { name: 'Quick Walkin Client', phone: '9876540009' },
        title: 'Main Switchboard Fault',
        place: 'Edappally Toll, Kochi',
        workDate: '2026-12-10T12:00:00.000Z',
        receivedAmount: 2500,
        expenseAmount: 700,
        expenseCategory: 'electrical_materials',
        expenseDescription: 'MCB & wire',
        paymentMethod: 'upi',
        expensePaymentMethod: 'cash',
      }),
    });
    assert.equal(quickRes.status, 201);
    const quickBody = (await quickRes.json()) as {
      data: {
        work: {
          status: string;
          paidAmount: number;
          totalAmount: number;
          profitSummary: {
            billedProfit: number;
            realizedProfit: number;
            reconciledDirectCost: number;
          };
        };
        income: { amount: number };
        expense: { amount: number };
      };
    };
    assert.equal(quickBody.data.work.status, 'completed');
    assert.equal(quickBody.data.work.totalAmount, 2500);
    assert.equal(quickBody.data.work.paidAmount, 2500);
    assert.equal(quickBody.data.income.amount, 2500);
    assert.equal(quickBody.data.expense.amount, 700);
    assert.equal(quickBody.data.work.profitSummary.reconciledDirectCost, 700);
    assert.equal(quickBody.data.work.profitSummary.billedProfit, 1800);
    assert.equal(quickBody.data.work.profitSummary.realizedProfit, 1800);

    console.log(
      '[Verify Phase 4] Work CRUD, materials, financial guards, status/dates, employee assignments & history, and filters passed!'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase4Verification().catch((error) => {
  console.error('[Verify Phase 4] Failed:', error);
  process.exit(1);
});
