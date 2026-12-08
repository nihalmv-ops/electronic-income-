import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
import { Counter, Customer, Expense, ExpenseCategoryModel, User, Work } from '../models';
import { deleteReceiptFileIfExists } from '../utils/receiptStorage';

async function runPhase6Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase6_verify`;
  await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();

  const models = [Counter, User, Customer, Work, ExpenseCategoryModel, Expense];
  for (const model of models) {
    await model.syncIndexes();
  }

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const apiBase = `http://127.0.0.1:${address.port}/api`;

  const uploadedFilesToClean: string[] = [];

  try {
    await User.create({
      name: 'Phase6 Admin',
      email: 'phase6-admin@electricalservice.local',
      passwordHash: 'VerifyPass#2026',
    });

    // 1. Auth guard
    const unauthRes = await fetch(`${apiBase}/expenses/summary`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phase6-admin@electricalservice.local',
        password: 'VerifyPass#2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    const {
      data: { token },
    } = (await loginRes.json()) as { data: { token: string } };
    const authJsonHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 2. Default categories + custom category create & edit
    const catListRes = await fetch(`${apiBase}/expenses/categories`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(catListRes.status, 200);
    const catListBody = (await catListRes.json()) as {
      data: { items: Array<{ _id: string; slug: string; name: string }> };
    };
    assert.equal(catListBody.data.items.length, 7);

    const customCatRes = await fetch(`${apiBase}/expenses/categories`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        name: 'Safety Gear',
        description: 'Insulated gloves and helmets',
      }),
    });
    assert.equal(customCatRes.status, 201);
    const customCat = ((await customCatRes.json()) as {
      data: { category: { _id: string; slug: string } };
    }).data.category;
    assert.equal(customCat.slug, 'safety_gear');

    const editCatRes = await fetch(`${apiBase}/expenses/categories/${customCat._id}`, {
      method: 'PUT',
      headers: authJsonHeaders,
      body: JSON.stringify({ name: 'PPE & Safety Gear' }),
    });
    assert.equal(editCatRes.status, 200);

    // 3. Create customer & work with estimated materialCost = 500, totalAmount = 2000
    const custRes = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        name: 'Mohan Traders',
        phone: '9847088990',
        address: '10 Market Road',
        location: 'Kozhikode',
      }),
    });
    const customer = ((await custRes.json()) as { data: { customer: { _id: string } } }).data
      .customer;

    const workRes = await fetch(`${apiBase}/works`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        customerId: customer._id,
        title: 'Warehouse Lighting Installation',
        locationAddress: '10 Market Road',
        materialCost: 500,
        materialCustomerCharge: 700,
        laborCharge: 1300,
      }),
    });
    const work = ((await workRes.json()) as { data: { work: { _id: string } } }).data.work;

    // 4. Create expense with valid PNG receipt & work link
    const validPngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const form1 = new FormData();
    form1.append('category', 'electrical_materials');
    form1.append('description', 'LED Flood Lights & MCB Pack');
    form1.append('amount', '650');
    form1.append('paymentMethod', 'upi');
    form1.append('vendorName', 'Lakshmi Electricals');
    form1.append('workId', work._id);
    form1.append('idempotencyKey', 'idem-exp-1');
    form1.append(
      'receipt',
      new Blob([validPngBytes], { type: 'image/png' }),
      'bill-101.png'
    );

    const exp1Res = await fetch(`${apiBase}/expenses`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form1,
    });
    assert.equal(exp1Res.status, 201);
    const exp1Body = (await exp1Res.json()) as {
      data: {
        expense: {
          _id: string;
          expenseId: string;
          receiptAttachment?: { fileName: string; mimeType: string };
        };
        materialAccountingWarning?: string;
      };
    };
    assert.equal(exp1Body.data.expense.expenseId, 'EXP-0001');
    assert.equal(exp1Body.data.expense.receiptAttachment?.mimeType, 'image/png');
    assert.ok(exp1Body.data.materialAccountingWarning);
    if (exp1Body.data.expense.receiptAttachment?.fileName) {
      uploadedFilesToClean.push(exp1Body.data.expense.receiptAttachment.fileName);
    }

    // Duplicate idempotency key blocked (409)
    const dupIdemRes = await fetch(`${apiBase}/expenses`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        category: 'electrical_materials',
        description: 'LED Flood Lights & MCB Pack',
        amount: 650,
        idempotencyKey: 'idem-exp-1',
      }),
    });
    assert.equal(dupIdemRes.status, 409);

    // Spoofed receipt magic bytes rejected (400)
    const fakeJpgForm = new FormData();
    fakeJpgForm.append(
      'receipt',
      new Blob([Buffer.from('not-really-a-jpeg')], { type: 'image/jpeg' }),
      'fake.jpg'
    );
    const spoofRes = await fetch(`${apiBase}/expenses/${exp1Body.data.expense._id}/receipt`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fakeJpgForm,
    });
    assert.equal(spoofRes.status, 400);

    // Download receipt endpoint returns exact PNG
    const receiptGetRes = await fetch(`${apiBase}/expenses/${exp1Body.data.expense._id}/receipt`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(receiptGetRes.status, 200);
    assert.equal(receiptGetRes.headers.get('content-type'), 'image/png');

    // 5. Add second linked expense (transport 150) & archived expense (999)
    const exp2Res = await fetch(`${apiBase}/expenses`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        category: 'petrol_and_transportation',
        description: 'Auto delivery to warehouse',
        amount: 150,
        paymentMethod: 'cash',
        workId: work._id,
      }),
    });
    assert.equal(exp2Res.status, 201);

    const exp3Res = await fetch(`${apiBase}/expenses`, {
      method: 'POST',
      headers: authJsonHeaders,
      body: JSON.stringify({
        category: 'shop_rent',
        description: 'Duplicate rent test entry',
        amount: 999,
        paymentMethod: 'bank_transfer',
      }),
    });
    assert.equal(exp3Res.status, 201);
    const exp3 = ((await exp3Res.json()) as { data: { expense: { _id: string } } }).data.expense;

    // Archive exp3 -> must NOT appear in active summary/reports/work summaries
    const archRes = await fetch(`${apiBase}/expenses/${exp3._id}`, {
      method: 'DELETE',
      headers: authJsonHeaders,
    });
    assert.equal(archRes.status, 200);

    // 6. Verify Work Expense Summary prevents double-counting materialCost (500 vs 650)
    const workExpRes = await fetch(`${apiBase}/expenses/work/${work._id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(workExpRes.status, 200);
    const workExpBody = (await workExpRes.json()) as {
      data: {
        summary: {
          workEstimatedMaterialCost: number;
          linkedMaterialExpenses: number;
          linkedOtherExpenses: number;
          effectiveMaterialCost: number;
          netJobExpenseCost: number;
          estimatedGrossMargin: number;
          doubleCountingPrevented: boolean;
        };
      };
    };
    assert.equal(workExpBody.data.summary.workEstimatedMaterialCost, 500);
    assert.equal(workExpBody.data.summary.linkedMaterialExpenses, 650);
    assert.equal(workExpBody.data.summary.linkedOtherExpenses, 150);
    assert.equal(workExpBody.data.summary.effectiveMaterialCost, 650);
    assert.equal(workExpBody.data.summary.netJobExpenseCost, 800);
    assert.equal(workExpBody.data.summary.estimatedGrossMargin, 1200);
    assert.equal(workExpBody.data.summary.doubleCountingPrevented, true);

    // 7. Verify summary excludes archived 999 -> active total = 650 + 150 = 800
    const sumRes = await fetch(`${apiBase}/expenses/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(sumRes.status, 200);
    const sumBody = (await sumRes.json()) as {
      data: {
        todayExpenses: number;
        weeklyExpenses: number;
        monthlyExpenses: number;
        yearlyExpenses: number;
        totalExpenses: number;
      };
    };
    assert.equal(sumBody.data.todayExpenses, 800);
    assert.equal(sumBody.data.weeklyExpenses, 800);
    assert.equal(sumBody.data.monthlyExpenses, 800);
    assert.equal(sumBody.data.yearlyExpenses, 800);
    assert.equal(sumBody.data.totalExpenses, 800);

    // 8. All 6 report types return 800
    for (const type of ['daily', 'weekly', 'monthly', 'yearly', 'category', 'custom']) {
      const repRes = await fetch(`${apiBase}/expenses/reports?type=${type}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(repRes.status, 200);
      const repBody = (await repRes.json()) as { data: { totals: { totalAmount: number } } };
      assert.equal(repBody.data.totals.totalAmount, 800);
    }

    // 9. Restore exp3 -> active total becomes 1799
    const restoreRes = await fetch(`${apiBase}/expenses/${exp3._id}/restore`, {
      method: 'POST',
      headers: authJsonHeaders,
    });
    assert.equal(restoreRes.status, 200);

    const sumAfterRestore = await fetch(`${apiBase}/expenses/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const sumAfterBody = (await sumAfterRestore.json()) as {
      data: { totalExpenses: number };
    };
    assert.equal(sumAfterBody.data.totalExpenses, 1799);

    console.log(
      '[Verify Phase 6] Expenses, custom categories, secure receipt upload, work reconciliation, archiving, and reports passed!'
    );
  } finally {
    for (const fileName of uploadedFilesToClean) {
      await deleteReceiptFileIfExists(fileName);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase6Verification().catch((error) => {
  console.error('[Verify Phase 6] Failed:', error);
  process.exit(1);
});
