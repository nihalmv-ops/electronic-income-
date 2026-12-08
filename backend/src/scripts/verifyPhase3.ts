import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
import { Counter, Customer, Income, User, Work } from '../models';

async function runPhase3Verification(): Promise<void> {
  const testDbUri = `${env.MONGODB_URI}_phase3_verify`;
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
    const admin = await User.create({
      name: 'Phase3 Admin',
      email: 'phase3-admin@electricalservice.local',
      passwordHash: 'VerifyPass#2026',
    });

    // 1. Auth required for customer endpoints
    const unauthRes = await fetch(`${apiBase}/customers`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'phase3-admin@electricalservice.local',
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

    // 2. Validation & Customer Creation (auto customerId + registrationDate)
    const invalidPhoneRes = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Bad Phone User',
        phone: '123',
        address: '10 Main Road',
        location: 'Kozhikode',
      }),
    });
    assert.equal(invalidPhoneRes.status, 400);

    const c1Res = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Arjun Menon',
        phone: '9876543210',
        alternatePhone: '9876500001',
        address: '12 Beach Road, Near Lighthouse',
        location: 'Kozhikode',
        notes: '3-phase commercial connection',
      }),
    });
    assert.equal(c1Res.status, 201);
    const c1Body = (await c1Res.json()) as {
      data: { customer: { _id: string; customerId: string; registrationDate: string } };
    };
    const customer1 = c1Body.data.customer;
    assert.equal(customer1.customerId, 'CUST-0001');
    assert.ok(customer1.registrationDate);

    // Duplicate phone with formatting rejected (409)
    const dupPhoneRes = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Duplicate Arjun',
        phone: '98765-43210',
        address: '99 Other Street',
        location: 'Kozhikode',
      }),
    });
    assert.equal(dupPhoneRes.status, 409);

    const c2Res = await fetch(`${apiBase}/customers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Meera Nair',
        phone: '+91 9447011223',
        address: '45 Hill View Colony',
        location: 'Kochi',
      }),
    });
    assert.equal(c2Res.status, 201);
    const c2Body = (await c2Res.json()) as {
      data: { customer: { _id: string; customerId: string } };
    };
    const customer2 = c2Body.data.customer;
    assert.equal(customer2.customerId, 'CUST-0002');

    // 3. Edit customer
    const editRes = await fetch(`${apiBase}/customers/${customer1._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        location: 'Calicut Beach',
        notes: 'Updated wiring notes',
      }),
    });
    assert.equal(editRes.status, 200);
    const editBody = (await editRes.json()) as {
      data: { customer: { location: string; notes: string } };
    };
    assert.equal(editBody.data.customer.location, 'Calicut Beach');
    assert.equal(editBody.data.customer.notes, 'Updated wiring notes');

    // 4. Create real Work & Income records for customer1
    const work1 = await Work.create({
      workNumber: 'WRK-301',
      customerId: customer1._id,
      title: 'Main Breaker Replacement',
      serviceType: 'panel_upgrade',
      locationAddress: '12 Beach Road',
      status: 'completed',
      laborCharge: 2500,
      materialCost: 1500,
      discount: 0,
      paidAmount: 2500,
      createdBy: admin._id,
    });
    await Work.create({
      workNumber: 'WRK-302',
      customerId: customer1._id,
      title: 'Inverter Backup Line',
      serviceType: 'wiring',
      locationAddress: '12 Beach Road',
      status: 'pending',
      laborCharge: 1200,
      materialCost: 800,
      discount: 0,
      paidAmount: 0,
      createdBy: admin._id,
    });
    await Income.create({
      receiptNumber: 'RCP-301',
      workId: work1._id,
      customerId: customer1._id,
      amount: 2500,
      paymentMethod: 'upi',
      transactionReference: 'UPI-P3-001',
      recordedBy: admin._id,
    });

    // 5. Search & Filters & Pagination
    const byIdRes = await fetch(`${apiBase}/customers?search=CUST-0001`, { headers: authHeaders });
    assert.equal(byIdRes.status, 200);
    const byIdBody = (await byIdRes.json()) as {
      data: { items: Array<{ customerId: string; totalWorks: number; pendingPayment: number }> };
    };
    assert.equal(byIdBody.data.items.length, 1);
    assert.equal(byIdBody.data.items[0].totalWorks, 2);
    assert.equal(byIdBody.data.items[0].pendingPayment, 3500);

    const byPhoneRes = await fetch(`${apiBase}/customers?search=9447011223`, { headers: authHeaders });
    const byPhoneBody = (await byPhoneRes.json()) as { data: { items: Array<{ name: string }> } };
    assert.equal(byPhoneBody.data.items.length, 1);
    assert.equal(byPhoneBody.data.items[0].name, 'Meera Nair');

    const byLocRes = await fetch(`${apiBase}/customers?location=Kochi`, { headers: authHeaders });
    const byLocBody = (await byLocRes.json()) as { data: { items: Array<{ name: string }> } };
    assert.equal(byLocBody.data.items.length, 1);
    assert.equal(byLocBody.data.items[0].name, 'Meera Nair');

    const pendingRes = await fetch(`${apiBase}/customers?pendingOnly=true`, { headers: authHeaders });
    const pendingBody = (await pendingRes.json()) as { data: { items: Array<{ customerId: string }> } };
    assert.equal(pendingBody.data.items.length, 1);
    assert.equal(pendingBody.data.items[0].customerId, 'CUST-0001');

    const pageRes = await fetch(`${apiBase}/customers?page=1&limit=1`, { headers: authHeaders });
    const pageBody = (await pageRes.json()) as {
      data: { items: unknown[]; pagination: { totalItems: number; totalPages: number } };
    };
    assert.equal(pageBody.data.items.length, 1);
    assert.equal(pageBody.data.pagination.totalItems, 2);
    assert.equal(pageBody.data.pagination.totalPages, 2);

    // 6. Customer Profile, Repair History, and Payment History
    const profileRes = await fetch(`${apiBase}/customers/${customer1._id}`, {
      headers: authHeaders,
    });
    assert.equal(profileRes.status, 200);
    const profileBody = (await profileRes.json()) as {
      data: {
        summary: {
          totalWorks: number;
          completedWorks: number;
          pendingWorks: number;
          totalBilledAmount: number;
          totalAmountReceived: number;
          outstandingBalance: number;
        };
      };
    };
    assert.equal(profileBody.data.summary.totalWorks, 2);
    assert.equal(profileBody.data.summary.completedWorks, 1);
    assert.equal(profileBody.data.summary.pendingWorks, 1);
    assert.equal(profileBody.data.summary.totalBilledAmount, 6000);
    assert.equal(profileBody.data.summary.totalAmountReceived, 2500);
    assert.equal(profileBody.data.summary.outstandingBalance, 3500);

    const worksRes = await fetch(`${apiBase}/customers/${customer1._id}/works`, {
      headers: authHeaders,
    });
    assert.equal(worksRes.status, 200);
    const worksBody = (await worksRes.json()) as { data: { items: unknown[] } };
    assert.equal(worksBody.data.items.length, 2);

    const paymentsRes = await fetch(`${apiBase}/customers/${customer1._id}/payments`, {
      headers: authHeaders,
    });
    assert.equal(paymentsRes.status, 200);
    const paymentsBody = (await paymentsRes.json()) as { data: { items: unknown[] } };
    assert.equal(paymentsBody.data.items.length, 1);

    // 7. Archive preserves repair & payment history
    const archiveRes = await fetch(`${apiBase}/customers/${customer1._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(archiveRes.status, 200);

    const activeListRes = await fetch(`${apiBase}/customers?status=active`, { headers: authHeaders });
    const activeListBody = (await activeListRes.json()) as {
      data: { items: Array<{ customerId: string }> };
    };
    assert.equal(activeListBody.data.items.length, 1);
    assert.equal(activeListBody.data.items[0].customerId, 'CUST-0002');

    const archivedListRes = await fetch(`${apiBase}/customers?status=archived`, {
      headers: authHeaders,
    });
    const archivedListBody = (await archivedListRes.json()) as {
      data: { items: Array<{ customerId: string }> };
    };
    assert.equal(archivedListBody.data.items.length, 1);
    assert.equal(archivedListBody.data.items[0].customerId, 'CUST-0001');

    // History still intact after archive
    const worksAfterArchive = await fetch(`${apiBase}/customers/${customer1._id}/works`, {
      headers: authHeaders,
    });
    const worksAfterBody = (await worksAfterArchive.json()) as { data: { items: unknown[] } };
    assert.equal(worksAfterBody.data.items.length, 2);

    const paymentsAfterArchive = await fetch(`${apiBase}/customers/${customer1._id}/payments`, {
      headers: authHeaders,
    });
    const paymentsAfterBody = (await paymentsAfterArchive.json()) as { data: { items: unknown[] } };
    assert.equal(paymentsAfterBody.data.items.length, 1);

    // Restore archived customer
    const restoreRes = await fetch(`${apiBase}/customers/${customer1._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ isArchived: false }),
    });
    assert.equal(restoreRes.status, 200);

    console.log(
      '[Verify Phase 3] Customer registration, editing, search/filters, pagination, profile totals, archiving, and history passed!'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

runPhase3Verification().catch((error) => {
  console.error('[Verify Phase 3] Failed:', error);
  process.exit(1);
});
