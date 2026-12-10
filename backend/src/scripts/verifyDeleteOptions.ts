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

async function runDeleteVerification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_delete_verify`;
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
      name: 'Delete Admin',
      email: 'delete-admin@electricalmanager.local',
      passwordHash: 'Password@123',
      role: 'admin',
      isActive: true,
    });

    const loginRes = await fetch(`${apiBase}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'delete-admin@electricalmanager.local',
        password: 'Password@123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const token = ((await loginRes.json()) as { data: { token: string } }).data.token;
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    // 1. Safe & Force Delete on Income + Work Balance Recalculation
    const cust1 = await Customer.create({
      name: 'Customer One',
      phone: '9876501001',
      address: 'Street 1',
      location: 'Kochi',
    });

    const workRes = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: cust1._id.toString(),
        title: 'Generator Rewiring',
        description: 'Full rewiring',
        locationAddress: 'Street 1',
        laborCharge: 10000,
        otherCharges: 0,
      }),
    });
    assert.equal(workRes.status, 201);
    const work1 = ((await workRes.json()) as { data: { work: { _id: string } } }).data.work;

    const incRes = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: cust1._id.toString(),
        workId: work1._id,
        amount: 6000,
        paymentMethod: 'cash',
      }),
    });
    assert.equal(incRes.status, 201);
    const inc1 = ((await incRes.json()) as { data: { payment: { _id: string } } }).data.payment;

    // Work safe delete must block (409) when payments exist
    const safeWorkDel = await fetch(`${apiBase}/works/${work1._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeWorkDel.status, 409);

    // Income safe permanent delete must block (409) when linked to work
    const safeIncDel = await fetch(`${apiBase}/income/${inc1._id}/permanent`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeIncDel.status, 409);

    // Force delete Income -> recalculates Work paidAmount back to 0 and paymentStatus to unpaid!
    const forceIncDel = await fetch(`${apiBase}/income/${inc1._id}/permanent?force=true`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(forceIncDel.status, 200);

    const updatedWork = await Work.findById(work1._id).lean();
    assert.equal(updatedWork?.paidAmount, 0);
    assert.equal(updatedWork?.paymentStatus, 'unpaid');

    // Customer safe permanent delete blocks (409) while work1 exists -> force=true cascades cleanly
    const safeCustDel = await fetch(`${apiBase}/customers/${cust1._id}/permanent`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeCustDel.status, 409);

    const forceCustDel = await fetch(`${apiBase}/customers/${cust1._id}/permanent?force=true`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(forceCustDel.status, 200);
    assert.equal(await Customer.findById(cust1._id), null);
    assert.equal(await Work.findById(work1._id), null);

    // 2. Expense permanent delete (unlinked works immediately without force)
    const exp = await Expense.create({
      title: 'Test Tester',
      category: 'tools_and_equipment',
      amount: 450,
      paymentMethod: 'cash',
    });
    const safeExpDel = await fetch(`${apiBase}/expenses/${exp._id}/permanent`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeExpDel.status, 200);
    assert.equal(await Expense.findById(exp._id), null);

    // 3. Employee, Attendance, Salary Record & Salary Voucher Safe + Force Delete + Recalculation
    const empRes = await fetch(`${apiBase}/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Delete Test Staff',
        phone: '9876502002',
        role: 'electrician',
        salaryType: 'monthly',
        monthlySalary: 20000,
      }),
    });
    assert.equal(empRes.status, 201);
    const emp = ((await empRes.json()) as { data: { employee: { _id: string } } }).data.employee;

    const attRes = await fetch(`${apiBase}/attendance`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: emp._id,
        date: '2026-12-05',
        status: 'present',
      }),
    });
    assert.equal(attRes.status, 201);
    const att = ((await attRes.json()) as { data: { attendance: { _id: string } } }).data
      .attendance;

    const genSalRes = await fetch(`${apiBase}/salaries/generate`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: emp._id,
        salaryMonth: '2026-12',
      }),
    });
    assert.equal(genSalRes.status, 201);
    const salRec = ((await genSalRes.json()) as { data: { salaryRecord: { _id: string } } }).data
      .salaryRecord;

    const salPayRes = await fetch(`${apiBase}/salaries/payments`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: emp._id,
        salaryRecordId: salRec._id,
        paymentMonth: '2026-12',
        paymentType: 'partial',
        baseAmount: 8000,
        paymentMethod: 'bank_transfer',
      }),
    });
    assert.equal(salPayRes.status, 201);
    const salPay = ((await salPayRes.json()) as {
      data: { payment: { _id: string; linkedExpenseId: { _id: string } } };
    }).data.payment;

    // Attendance safe delete blocks (409) when SalaryRecord exists for 2026-12
    const safeAttDel = await fetch(`${apiBase}/attendance/${att._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeAttDel.status, 409);

    // Salary Voucher safe delete blocks (409) -> force=true deletes voucher, deletes linked expense, recalculates SalaryRecord back to paidAmount=0!
    const safeSalPayDel = await fetch(`${apiBase}/salaries/payments/${salPay._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeSalPayDel.status, 409);

    const forceSalPayDel = await fetch(`${apiBase}/salaries/payments/${salPay._id}?force=true`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(forceSalPayDel.status, 200);
    assert.equal(await Expense.findById(salPay.linkedExpenseId._id), null);

    const updatedRec = await SalaryRecord.findById(salRec._id).lean();
    assert.equal(updatedRec?.paidAmount, 0);
    assert.equal(updatedRec?.pendingAmount, 20000);
    assert.equal(updatedRec?.status, 'generated');

    // Employee safe delete blocks (409) while attendance & salary record exist -> force=true cascades cleanly
    const safeEmpDel = await fetch(`${apiBase}/employees/${emp._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(safeEmpDel.status, 409);

    const forceEmpDel = await fetch(`${apiBase}/employees/${emp._id}?force=true`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(forceEmpDel.status, 200);
    assert.equal(await Employee.findById(emp._id), null);
    assert.equal(await Attendance.findById(att._id), null);
    assert.equal(await SalaryRecord.findById(salRec._id), null);

    console.log(
      '[Verify Delete Options] Safe delete guards (409), force cascade cleanup, and financial balance recalculations passed across all modules!'
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runDeleteVerification().catch((error) => {
  console.error('[Verify Delete Options] Failed:', error);
  process.exit(1);
});
