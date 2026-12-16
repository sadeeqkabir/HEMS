import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import test from 'node:test';

const projectRoot = resolve(import.meta.dirname, '..');
const setupKey = 'test-only-manual-setup-key';

async function startApi(dataDirectory, apiSetupKey = setupKey, nodeEnv = 'test') {
  const env = {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: '0',
    NODE_ENV: nodeEnv,
    HEMS_DATA_DIR: dataDirectory,
  };
  if (apiSetupKey === null) delete env.HEMS_SETUP_KEY;
  else env.HEMS_SETUP_KEY = apiSetupKey;

  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: projectRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  const port = await new Promise((resolvePort, reject) => {
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) resolvePort(Number(match[1]));
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`API exited before listening (${code}): ${output}`)));
  });

  return { child, baseUrl: `http://127.0.0.1:${port}`, getOutput: () => output };
}

async function stopApi(api) {
  if (api.child.exitCode !== null) return;
  const exited = once(api.child, 'exit');
  api.child.kill();
  await exited;
}

async function request(api, path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${api.baseUrl}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    payload: await response.json(),
    cookie: response.headers.get('set-cookie')?.split(';')[0] || cookie,
  };
}

test('generates a local setup key when first-time setup is unconfigured', async (t) => {
  const dataDirectory = mkdtempSync(join(tmpdir(), 'hustler-api-auto-key-'));
  const api = await startApi(dataDirectory, null);

  t.after(async () => {
    await stopApi(api);
    rmSync(dataDirectory, { recursive: true, force: true });
  });

  const setupStatus = await request(api, '/api/auth/setup-status');
  assert.deepEqual(setupStatus.payload, {
    setupRequired: true,
    setupConfigured: true,
  });

  const setupKey = api.getOutput().match(/One-time CEO setup key: ([\w-]+)/)?.[1];
  assert.ok(setupKey);
  const setup = await request(api, '/api/auth/setup', {
    method: 'POST',
    body: {
      setupKey,
      name: 'Chief Executive',
      email: 'ceo@example.com',
      password: 'a-secure-password',
    },
  });
  assert.equal(setup.status, 201);
});

test('requires a configured key in production before CEO setup is enabled', async (t) => {
  const dataDirectory = mkdtempSync(join(tmpdir(), 'hustler-api-no-key-'));
  const api = await startApi(dataDirectory, null, 'production');

  t.after(async () => {
    await stopApi(api);
    rmSync(dataDirectory, { recursive: true, force: true });
  });

  const setupStatus = await request(api, '/api/auth/setup-status');
  assert.deepEqual(setupStatus.payload, {
    setupRequired: true,
    setupConfigured: false,
  });

  const setup = await request(api, '/api/auth/setup', {
    method: 'POST',
    body: {},
  });
  assert.equal(setup.status, 503);
});

test('secures setup, accounts, permissions, and editable business records', async (t) => {
  const dataDirectory = mkdtempSync(join(tmpdir(), 'hustler-api-'));
  let api = await startApi(dataDirectory);

  t.after(async () => {
    if (api) await stopApi(api);
    rmSync(dataDirectory, { recursive: true, force: true });
  });

  const setupStatus = await request(api, '/api/auth/setup-status');
  assert.deepEqual(setupStatus.payload, {
    setupRequired: true,
    setupConfigured: true,
  });

  const unauthorized = await request(api, '/api/dashboard');
  assert.equal(unauthorized.status, 401);

  const invalidSetup = await request(api, '/api/auth/setup', {
    method: 'POST',
    body: {
      setupKey: `${setupKey}-incorrect`,
      name: 'CEO',
      email: 'ceo@example.com',
      password: 'a-secure-password',
    },
  });
  assert.equal(invalidSetup.status, 403);

  const setup = await request(api, '/api/auth/setup', {
    method: 'POST',
    body: {
      setupKey,
      name: 'Chief Executive',
      email: 'ceo@example.com',
      password: 'a-secure-password',
    },
  });
  assert.equal(setup.status, 201);
  assert.equal(setup.payload.user.role, 'ceo');
  assert.equal('passwordHash' in setup.payload.user, false);
  let ceoCookie = setup.cookie;

  const initialDashboard = await request(api, '/api/dashboard', { cookie: ceoCookie });
  assert.equal(initialDashboard.payload.summary.salesTotal, 301250);
  const ceoWrite = await request(api, '/api/sales', {
    method: 'POST',
    cookie: ceoCookie,
    body: { city: 'Kano', product: 'Popcorn 65g', quantity: 2, unitPrice: 1000 },
  });
  assert.equal(ceoWrite.status, 403);

  const duplicateSetup = await request(api, '/api/auth/setup', {
    method: 'POST',
    body: {
      setupKey,
      name: 'Chief Executive',
      email: 'ceo@example.com',
      password: 'a-secure-password',
    },
  });
  assert.equal(duplicateSetup.status, 409);

  const managerCreation = await request(api, '/api/users', {
    method: 'POST',
    cookie: ceoCookie,
    body: { name: 'Operations Manager', email: 'manager@example.com', role: 'manager' },
  });
  assert.equal(managerCreation.status, 201);
  const managerId = managerCreation.payload.user.id;

  const missingKyc = await request(api, '/api/users', {
    method: 'POST',
    cookie: ceoCookie,
    body: { name: 'Sales Staff', email: 'staff@example.com', role: 'staff' },
  });
  assert.equal(missingKyc.status, 400);
  assert.equal(missingKyc.payload.error.message, 'Staff KYC data must be a JSON object');

  const sensitiveKyc = await request(api, '/api/users', {
    method: 'POST',
    cookie: ceoCookie,
    body: {
      name: 'Sensitive Staff',
      email: 'sensitive@example.com',
      role: 'staff',
      kyc: {
        governmentIdType: 'National Identification Number (NIN)',
        governmentIdNumber: '12345678901',
        verificationReference: 'VERIFY-SENSITIVE-001',
        governmentIdVerified: true,
        faceVerified: true,
      },
    },
  });
  assert.equal(sensitiveKyc.status, 400);
  assert.match(sensitiveKyc.payload.error.message, /do not submit ID numbers/);

  const incompleteKyc = await request(api, '/api/users', {
    method: 'POST',
    cookie: ceoCookie,
    body: {
      name: 'Unverified Staff',
      email: 'unverified@example.com',
      role: 'staff',
      kyc: {
        governmentIdType: 'National Identification Number (NIN)',
        verificationReference: 'VERIFY-INCOMPLETE',
        governmentIdVerified: true,
        faceVerified: false,
      },
    },
  });
  assert.equal(incompleteKyc.status, 400);
  assert.equal(incompleteKyc.payload.error.message, 'Government ID and face verification must both be completed');

  const verifiedStaffCreation = await request(api, '/api/users', {
    method: 'POST',
    cookie: ceoCookie,
    body: {
      name: 'Sales Staff',
      email: 'staff@example.com',
      role: 'staff',
      kyc: {
        governmentIdType: 'National Identification Number (NIN)',
        verificationReference: 'VERIFY-STAFF-001',
        governmentIdVerified: true,
        faceVerified: true,
      },
    },
  });
  assert.equal(verifiedStaffCreation.status, 201);
  assert.equal(verifiedStaffCreation.payload.user.kyc.governmentIdVerified, true);
  assert.equal(verifiedStaffCreation.payload.user.kyc.faceVerified, true);
  assert.equal(verifiedStaffCreation.payload.user.kyc.verifiedBy.id, setup.payload.user.id);
  assert.equal('governmentIdNumber' in verifiedStaffCreation.payload.user, false);
  assert.equal('faceImage' in verifiedStaffCreation.payload.user, false);
  const staffCreation = verifiedStaffCreation;
  const staffId = staffCreation.payload.user.id;

  const managerLogin = await request(api, '/api/auth/login', {
    method: 'POST',
    body: { email: 'manager@example.com', password: managerCreation.payload.temporaryPassword },
  });
  assert.equal(managerLogin.status, 200);
  assert.equal(managerLogin.payload.user.mustChangePassword, true);
  let managerCookie = managerLogin.cookie;

  const blockedUntilPasswordChanged = await request(api, '/api/dashboard', { cookie: managerCookie });
  assert.equal(blockedUntilPasswordChanged.status, 403);
  const managerPasswordChange = await request(api, '/api/auth/change-password', {
    method: 'POST',
    cookie: managerCookie,
    body: { currentPassword: managerCreation.payload.temporaryPassword, newPassword: 'manager-new-password' },
  });
  assert.equal(managerPasswordChange.status, 200);
  managerCookie = managerPasswordChange.cookie;

  const invalidSale = await request(api, '/api/sales', {
    method: 'POST',
    cookie: managerCookie,
    body: { city: 'Kano', product: 'Unknown', quantity: 2, unitPrice: 1000 },
  });
  assert.equal(invalidSale.status, 400);
  assert.equal(invalidSale.payload.error.message, 'Select a valid product');

  const saleResponse = await request(api, '/api/sales', {
    method: 'POST',
    cookie: managerCookie,
    body: { city: 'Enugu', product: 'Popcorn 65g', quantity: 2, unitPrice: 1000 },
  });
  assert.equal(saleResponse.status, 201);
  const { sale } = saleResponse.payload;
  assert.equal(sale.total, 2000);

  const saleUpdate = await request(api, `/api/sales/${sale.id}`, {
    method: 'PUT',
    cookie: managerCookie,
    body: { city: 'Enugu', product: 'Popcorn 65g', quantity: 3, unitPrice: 1000, status: 'Pending' },
  });
  assert.equal(saleUpdate.payload.sale.total, 3000);
  assert.equal(saleUpdate.payload.sale.status, 'Pending');

  const invalidDate = await request(api, '/api/expenses', {
    method: 'POST',
    cookie: managerCookie,
    body: { category: 'Transport', description: 'Delivery', amount: 12000, date: '9999-99-99' },
  });
  assert.equal(invalidDate.status, 400);

  const expenseResponse = await request(api, '/api/expenses', {
    method: 'POST',
    cookie: managerCookie,
    body: { category: 'Transport', description: 'Delivery', amount: 12000, date: '2026-12-08' },
  });
  assert.equal(expenseResponse.status, 201);
  const expenseId = expenseResponse.payload.expense.id;
  const expenseUpdate = await request(api, `/api/expenses/${expenseId}`, {
    method: 'PUT',
    cookie: managerCookie,
    body: { category: 'Transport', description: 'Corrected delivery cost', amount: 9000, date: '2026-12-08' },
  });
  assert.equal(expenseUpdate.payload.expense.amount, 9000);
  await request(api, `/api/expenses/${expenseId}`, { method: 'DELETE', cookie: managerCookie });
  const afterExpenseDelete = await request(api, '/api/dashboard', { cookie: managerCookie });
  assert.equal(afterExpenseDelete.payload.summary.expensesTotal, 84500);

  const stockCreation = await request(api, '/api/inventory', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Test stock', quantity: 22, amount: 45, state: 'Enugu' },
  });
  assert.equal(stockCreation.status, 201, `${JSON.stringify(stockCreation.payload)}\n${api.getOutput()}`);
  assert.equal(stockCreation.payload.stockLevel.zone, 'South East');
  assert.equal(stockCreation.payload.stockLevel.state, 'Enugu');
  const initialStock = await request(api, '/api/inventory', { cookie: managerCookie });
  assert.ok(initialStock.payload.stockLevels.every((item) => typeof item.state === 'string' && typeof item.zone === 'string'));
  const stockId = stockCreation.payload.stockLevel.id;
  const stockUpdate = await request(api, `/api/inventory/${stockId}`, {
    method: 'PUT',
    cookie: managerCookie,
    body: { name: 'Corrected stock', quantity: 25, amount: 55, state: 'Kano' },
  });
  assert.equal(stockUpdate.payload.stockLevel.count, '25 pcs');
  assert.equal(stockUpdate.payload.stockLevel.zone, 'North West');
  const invalidStockState = await request(api, '/api/inventory', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Invalid region', quantity: 1, amount: 10, state: 'Accra' },
  });
  assert.equal(invalidStockState.status, 400);
  await request(api, `/api/inventory/${stockId}`, { method: 'DELETE', cookie: managerCookie });

  const reportCreation = await request(api, '/api/staff-reports', {
    method: 'POST',
    cookie: managerCookie,
    body: { staffName: 'Test Staff', status: 'Present', notes: '', date: '2026-12-08' },
  });
  const reportId = reportCreation.payload.staffReport.id;
  const reportUpdate = await request(api, `/api/staff-reports/${reportId}`, {
    method: 'PUT',
    cookie: managerCookie,
    body: { staffName: 'Corrected Staff', status: 'Late', notes: 'Updated report', date: '2026-12-08' },
  });
  assert.equal(reportUpdate.payload.staffReport.staffName, 'Corrected Staff');
  await request(api, `/api/staff-reports/${reportId}`, { method: 'DELETE', cookie: managerCookie });

  const operationCreation = await request(api, '/api/operations', {
    method: 'POST',
    cookie: managerCookie,
    body: { title: 'Test delivery', status: 'Pending' },
  });
  const operationId = operationCreation.payload.operation.id;
  const operationUpdate = await request(api, `/api/operations/${operationId}`, {
    method: 'PUT',
    cookie: managerCookie,
    body: { title: 'Corrected delivery', status: 'Done' },
  });
  assert.equal(operationUpdate.payload.operation.status, 'Done');
  await request(api, `/api/operations/${operationId}`, { method: 'DELETE', cookie: managerCookie });

  const permissionUpdate = await request(api, `/api/users/${staffId}/permissions`, {
    method: 'PATCH',
    cookie: managerCookie,
    body: { permissions: ['sales', 'inventory'] },
  });
  assert.deepEqual(permissionUpdate.payload.user.permissions, ['sales', 'inventory']);
  const forbiddenStaffPermissions = await request(api, `/api/users/${staffId}/permissions`, {
    method: 'PATCH',
    cookie: managerCookie,
    body: { permissions: ['expenses', 'products'] },
  });
  assert.equal(forbiddenStaffPermissions.status, 400);

  const staffLogin = await request(api, '/api/auth/login', {
    method: 'POST',
    body: { email: 'staff@example.com', password: staffCreation.payload.temporaryPassword },
  });
  assert.equal(staffLogin.status, 200);
  let staffCookie = staffLogin.cookie;
  const staffPasswordChange = await request(api, '/api/auth/change-password', {
    method: 'POST',
    cookie: staffCookie,
    body: { currentPassword: staffCreation.payload.temporaryPassword, newPassword: 'staff-new-password' },
  });
  staffCookie = staffPasswordChange.cookie;
  assert.equal(staffPasswordChange.status, 200);

  const staffSales = await request(api, '/api/sales', { cookie: staffCookie });
  assert.equal(staffSales.status, 200);
  assert.ok(staffSales.payload.sales.some((item) => item.id === sale.id));
  assert.equal((await request(api, '/api/expenses', { cookie: staffCookie })).status, 403);
  assert.equal((await request(api, '/api/products', { cookie: staffCookie })).status, 403);
  assert.equal((await request(api, '/api/dashboard', { cookie: staffCookie })).status, 403);
  const staffWrite = await request(api, '/api/sales', {
    method: 'POST',
    cookie: staffCookie,
    body: { city: 'Kano', product: 'Popcorn 65g', quantity: 2, unitPrice: 1000 },
  });
  assert.equal(staffWrite.status, 403);

  const managerCannotCreateAccounts = await request(api, '/api/users', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Another Staff', email: 'another-staff@example.com', role: 'staff' },
  });
  assert.equal(managerCannotCreateAccounts.status, 403);

  const accountList = await request(api, '/api/users', { cookie: ceoCookie });
  assert.equal(accountList.status, 200);
  assert.ok(accountList.payload.users.every((user) => !('passwordHash' in user)));
  assert.equal(accountList.payload.users.find((user) => user.id === staffId).kyc.verificationReference, 'VERIFY-STAFF-001');
  const deactivateStaff = await request(api, `/api/users/${staffId}`, { method: 'DELETE', cookie: ceoCookie });
  assert.equal(deactivateStaff.status, 200);
  assert.equal((await request(api, '/api/sales', { cookie: staffCookie })).status, 401);

  await stopApi(api);
  api = await startApi(dataDirectory);
  const managerRelogin = await request(api, '/api/auth/login', {
    method: 'POST',
    body: { email: 'manager@example.com', password: 'manager-new-password' },
  });
  assert.equal(managerRelogin.status, 200);
  const persistedSales = await request(api, '/api/sales?limit=100', { cookie: managerRelogin.cookie });
  assert.ok(persistedSales.payload.sales.some((item) => item.id === sale.id && item.total === 3000));
  const deletedSale = await request(api, `/api/sales/${sale.id}`, { method: 'DELETE', cookie: managerRelogin.cookie });
  assert.equal(deletedSale.status, 200);
  const afterSaleDelete = await request(api, '/api/dashboard', { cookie: managerRelogin.cookie });
  assert.equal(afterSaleDelete.payload.summary.salesTotal, 301250);
});
