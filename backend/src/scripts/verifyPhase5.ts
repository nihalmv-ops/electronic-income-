import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
import { Counter, Customer, Income, User, Work } from '../models';

async function runPhase5Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase5_verify`;
  await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  const models = [Counter, User, Customer, Work, Income];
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
    await User.create({
      name: 'Phase5 Admin',
      email: 'phase5-admin@electricalservice.local',
      passwordHash: 'VerifyPass#2026',
    });

    // 1. Auth guard
    const unauthRes = await fetch(`${apiBase}/income/summary`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phase5-admin@electricalservice.local',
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

    // 2. Create Customer & Unpaid Work (Bill = 3000)
    const custRes = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Sandeep Verma',
        phone: '9847055667',
        address: '77 Power Grid Road',
        location: 'Kozhikode',
      }),
    });
    assert.equal(custRes.status, 201);
    const customer = ((await custRes.json()) as { data: { customer: { _id: string } } }).data
      .customer;

    const workRes = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        title: 'Commercial DB & Earthing Setup',
        locationAddress: '77 Power Grid Road',
        laborCharge: 2000,
        materialCost: 700,
        materialCustomerCharge: 1000,
        otherCharges: 0,
      }),
    });
    assert.equal(workRes.status, 201);
    const work = ((await workRes.json()) as { data: { work: { _id: string; totalAmount: number } } })
      .data.work;
    assert.equal(work.totalAmount, 3000);

    // Unpaid work must NOT count as received income; counts as pending customer payments
    const initialSummaryRes = await fetch(`${apiBase}/income/summary`, { headers: authHeaders });
    const initialSummary = ((await initialSummaryRes.json()) as {
      data: { totalReceivedPayments: number; pendingCustomerPayments: number };
    }).data;
    assert.equal(initialSummary.totalReceivedPayments, 0);
    assert.equal(initialSummary.pendingCustomerPayments, 3000);

    // 3. First instalment (1000 via Cash) with Idempotency key
    const p1Res = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        workId: work._id,
        amount: 1000,
        paymentMethod: 'cash',
        idempotencyKey: 'idem-p5-installment-1',
        notes: 'First instalment',
      }),
    });
    assert.equal(p1Res.status, 201);
    const p1Data = ((await p1Res.json()) as {
      data: {
        payment: {
          _id: string;
          paymentId: string;
          receiptNumber: string;
          previousPaymentsSnapshot: number;
          remainingBalanceSnapshot: number;
        };
      };
    }).data;
    assert.equal(p1Data.payment.paymentId, 'PAY-0001');
    assert.equal(p1Data.payment.receiptNumber, 'RCP-0001');
    assert.equal(p1Data.payment.previousPaymentsSnapshot, 0);
    assert.equal(p1Data.payment.remainingBalanceSnapshot, 2000);

    // Duplicate idempotency key rejected (409)
    const dupRes = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        workId: work._id,
        amount: 1000,
        paymentMethod: 'cash',
        idempotencyKey: 'idem-p5-installment-1',
      }),
    });
    assert.equal(dupRes.status, 409);

    // Unauthorized overpayment rejected (2500 > remaining 2000)
    const overpayBlockedRes = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        workId: work._id,
        amount: 2500,
        paymentMethod: 'upi',
      }),
    });
    assert.equal(overpayBlockedRes.status, 400);

    // 4. Second instalment (2000 via UPI) -> fully paid
    const p2Res = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        workId: work._id,
        amount: 2000,
        paymentMethod: 'upi',
        transactionReference: 'UPI-2026-9901',
        idempotencyKey: 'idem-p5-installment-2',
      }),
    });
    assert.equal(p2Res.status, 201);
    const p2Data = ((await p2Res.json()) as {
      data: {
        payment: {
          _id: string;
          previousPaymentsSnapshot: number;
          remainingBalanceSnapshot: number;
        };
      };
    }).data;
    assert.equal(p2Data.payment.previousPaymentsSnapshot, 1000);
    assert.equal(p2Data.payment.remainingBalanceSnapshot, 0);

    const workPaymentsRes = await fetch(`${apiBase}/income/work/${work._id}`, {
      headers: authHeaders,
    });
    const workPaymentsBody = (await workPaymentsRes.json()) as {
      data: {
        work: { paidAmount: number; balanceAmount: number; paymentStatus: string };
        items: unknown[];
      };
    };
    assert.equal(workPaymentsBody.data.work.paidAmount, 3000);
    assert.equal(workPaymentsBody.data.work.balanceAmount, 0);
    assert.equal(workPaymentsBody.data.work.paymentStatus, 'paid');
    assert.equal(workPaymentsBody.data.items.length, 2);

    // 5. Silent deletion blocked (405)
    const deleteBlockedRes = await fetch(`${apiBase}/income/${p2Data.payment._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(deleteBlockedRes.status, 405);

    // 6. Authorized refund (500 on p2) -> adjusts work paidAmount back to 2500 (partial)
    const refundRes = await fetch(`${apiBase}/income/${p2Data.payment._id}/refund`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        amount: 500,
        reason: 'Spare breaker returned unused',
      }),
    });
    assert.equal(refundRes.status, 201);

    // 7. Authorized correction (add 300 via Bank Transfer by correcting p1 from 1000 -> 1300)
    const correctRes = await fetch(`${apiBase}/income/${p1Data.payment._id}/correct`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        amount: 1300,
        paymentMethod: 'bank_transfer',
        transactionReference: 'NEFT-445566',
        reason: 'Customer paid additional 300 via bank transfer on same receipt',
      }),
    });
    assert.equal(correctRes.status, 200);
    const correctedDetail = ((await correctRes.json()) as {
      data: { payment: { auditHistory: unknown[] } };
    }).data;
    assert.equal(correctedDetail.payment.auditHistory.length, 2);

    // Net received = 1300 (bank_transfer) + 2000 (upi) - 500 (refund via upi) = 2800
    // Pending on work = 3000 - 2800 = 200
    const finalSummaryRes = await fetch(`${apiBase}/income/summary`, { headers: authHeaders });
    const finalSummary = ((await finalSummaryRes.json()) as {
      data: {
        todayIncome: number;
        weeklyIncome: number;
        monthlyIncome: number;
        yearlyIncome: number;
        totalReceivedPayments: number;
        pendingCustomerPayments: number;
        cashIncome: number;
        upiIncome: number;
        bankTransferIncome: number;
      };
    }).data;
    assert.equal(finalSummary.todayIncome, 2800);
    assert.equal(finalSummary.weeklyIncome, 2800);
    assert.equal(finalSummary.monthlyIncome, 2800);
    assert.equal(finalSummary.yearlyIncome, 2800);
    assert.equal(finalSummary.totalReceivedPayments, 2800);
    assert.equal(finalSummary.pendingCustomerPayments, 200);
    assert.equal(finalSummary.cashIncome, 0);
    assert.equal(finalSummary.upiIncome, 1500);
    assert.equal(finalSummary.bankTransferIncome, 1300);

    // 8. Authorized overpayment succeeds when explicitly authorized
    const authOverpayRes = await fetch(`${apiBase}/income`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        workId: work._id,
        amount: 400,
        paymentMethod: 'cash',
        allowOverpayment: true,
        overpaymentReason: 'Customer left 200 advance credit for future maintenance',
      }),
    });
    assert.equal(authOverpayRes.status, 201);

    // 9. Income Reports (daily, weekly, monthly, yearly, custom, payment_method)
    for (const type of ['daily', 'weekly', 'monthly', 'yearly', 'custom', 'payment_method']) {
      const repRes = await fetch(`${apiBase}/income/reports?type=${type}`, {
        headers: authHeaders,
      });
      assert.equal(repRes.status, 200);
      const repBody = (await repRes.json()) as {
        data: { totals: { netIncome: number } };
      };
      assert.equal(repBody.data.totals.netIncome, 3200);
    }

    // 10. Printable PDF Receipt generation
    const pdfRes = await fetch(`${apiBase}/income/${p1Data.payment._id}/receipt/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBytes = Buffer.from(await pdfRes.arrayBuffer());
    assert(pdfBytes.length > 500, 'PDF buffer should not be empty');
    assert.equal(pdfBytes.subarray(0, 5).toString('utf8'), '%PDF-');

    console.log(
      '[Verify Phase 5] Instalments, idempotency, overpayment protection, refunds, corrections, reports, and PDF receipts passed!'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase5Verification().catch((error) => {
  console.error('[Verify Phase 5] Failed:', error);
  process.exit(1);
});
