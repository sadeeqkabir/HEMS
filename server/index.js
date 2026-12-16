import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import {
  createSession,
  deleteSession,
  deleteSessionsForUser,
  getSession,
  hashPassword,
  sessionLifetimeSeconds,
  verifyPassword,
} from './auth.js';
import {
  createExpense,
  createOperation,
  createSale,
  createStaffReport,
  createStockLevel,
  createUser,
  deleteExpense,
  deleteOperation,
  deleteSale,
  deleteStaffReport,
  deleteStockLevel,
  findUserByEmail,
  findUserById,
  getDashboard,
  hasCeoAccount,
  listExpenses,
  listOperations,
  listSales,
  listStaffReports,
  listStockLevels,
  listUsers,
  setUserActive,
  updateExpense,
  updateOperation,
  updateSale,
  updateStaffPermissions,
  updateStaffReport,
  updateStockLevel,
  updateUserPassword,
} from './store.js';
import { getZoneForState } from '../shared/nigeriaLocations.js';

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || '127.0.0.1';
const maxBodyBytes = 16 * 1024;
const suppliedSetupKey = process.env.HEMS_SETUP_KEY?.trim() || '';
const generatedSetupKey = process.env.NODE_ENV !== 'production' && !suppliedSetupKey && !hasCeoAccount();
const configuredSetupKey = suppliedSetupKey || (generatedSetupKey ? randomBytes(32).toString('base64url') : '');
const validProducts = new Set(['Kilishi 56g', 'Kilishi 28g', 'Popcorn 65g', 'Popcorn 20g', 'Kuli Kuli']);
const validPermissions = new Set(['sales', 'inventory', 'staff', 'operations']);
const validExpenseCategories = new Set(['Supplies', 'Transport', 'Utilities', 'Payroll', 'Rent', 'Other']);
const validGovernmentIdTypes = new Set(['National Identification Number (NIN)', 'Voter identification card', 'International passport', 'Driver licence']);
const failedAuthAttempts = new Map();
const attemptLimit = 5;
const attemptWindowMs = 15 * 60 * 1000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(payload));
}

function setSessionCookie(response, token) {
  const secure = process.env.HEMS_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader('Set-Cookie', `hems_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetimeSeconds}${secure}`);
}

function clearSessionCookie(response) {
  const secure = process.env.HEMS_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader('Set-Cookie', `hems_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

function getCookie(request, name) {
  const prefix = `${name}=`;
  const cookie = (request.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : '';
}

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, passwordSalt, ...safeUser } = user;
  return safeUser;
}

function getAuthenticatedUser(request, response) {
  const token = getCookie(request, 'hems_session');
  const session = getSession(token);
  if (!session) return null;
  const user = findUserById(session.userId);
  if (!user || !user.active) {
    deleteSession(token);
    clearSessionCookie(response);
    return null;
  }
  return user;
}

function requireUser(request, response) {
  const user = getAuthenticatedUser(request, response);
  if (!user) throw new HttpError(401, 'Please sign in to continue');
  if (user.mustChangePassword) throw new HttpError(403, 'Change your temporary password to continue');
  return user;
}

function requireManager(user) {
  if (user.role !== 'manager') throw new HttpError(403, 'Only Managers can change business records');
}

function requireAccountAdmin(user) {
  if (user.role !== 'ceo' && user.role !== 'manager') throw new HttpError(403, 'You do not have permission to manage accounts');
}

function requireReadPermission(user, permission) {
  if (user.role === 'ceo' || user.role === 'manager') return;
  if (user.role === 'staff' && validPermissions.has(permission) && (user.permissions || []).includes(permission)) return;
  throw new HttpError(403, 'Your account does not have access to this information');
}

function validateObject(payload, label) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HttpError(400, `${label} must be a JSON object`);
  }
}

function requiredText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLength) {
    throw new HttpError(400, `${label} is required and must be ${maxLength} characters or fewer`);
  }
  return text;
}

function optionalText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > maxLength) throw new HttpError(400, `${label} must be ${maxLength} characters or fewer`);
  return text;
}

function validateDate(value) {
  const date = typeof value === 'string' && value ? value : new Date().toISOString().slice(0, 10);
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    throw new HttpError(400, 'Date must be a valid YYYY-MM-DD date');
  }
  return date;
}

function salesLimit(url) {
  const rawLimit = url.searchParams.get('limit');
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'Limit must be a whole number between 1 and 100');
  }
  return limit;
}

function validateEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Enter a valid email address');
  }
  return email;
}

function validatePassword(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) {
    throw new HttpError(400, 'Password must be between 12 and 128 characters');
  }
  return value;
}

function validateSale(payload) {
  validateObject(payload, 'Sale data');
  const city = requiredText(payload.city, 'Destination', 80);
  if (!validProducts.has(payload.product)) throw new HttpError(400, 'Select a valid product');
  if (!Number.isSafeInteger(payload.quantity) || payload.quantity < 1 || payload.quantity > 100000) {
    throw new HttpError(400, 'Quantity must be a whole number between 1 and 100000');
  }
  if (!Number.isSafeInteger(payload.unitPrice) || payload.unitPrice < 0 || payload.unitPrice > 100000000) {
    throw new HttpError(400, 'Unit price must be a whole number between 0 and 100000000');
  }
  const status = payload.status || 'Paid';
  if (status !== 'Paid' && status !== 'Pending') throw new HttpError(400, 'Select a valid payment status');
  return { city, product: payload.product, quantity: payload.quantity, unitPrice: payload.unitPrice, status };
}

function validateExpense(payload) {
  validateObject(payload, 'Expense data');
  if (!validExpenseCategories.has(payload.category)) throw new HttpError(400, 'Select a valid expense category');
  if (!Number.isSafeInteger(payload.amount) || payload.amount < 1 || payload.amount > 100000000) {
    throw new HttpError(400, 'Amount must be a whole number between 1 and 100000000');
  }
  return {
    category: payload.category,
    description: requiredText(payload.description, 'Description', 120),
    amount: payload.amount,
    date: validateDate(payload.date),
  };
}

function validateStockLevel(payload) {
  validateObject(payload, 'Inventory data');
  if (!Number.isSafeInteger(payload.quantity) || payload.quantity < 0 || payload.quantity > 1000000) {
    throw new HttpError(400, 'Quantity must be a whole number between 0 and 1000000');
  }
  if (!Number.isInteger(payload.amount) || payload.amount < 0 || payload.amount > 100) {
    throw new HttpError(400, 'Stock level must be a whole number between 0 and 100');
  }
  const state = requiredText(payload.state, 'Stock state', 60);
  const zone = getZoneForState(state);
  if (!zone) throw new HttpError(400, 'Select a valid Nigerian state or FCT');
  return { name: requiredText(payload.name, 'Product name', 80), quantity: payload.quantity, amount: payload.amount, state, zone };
}

function validateStaffKyc(payload, verifier) {
  validateObject(payload, 'Staff KYC data');
  const allowedFields = new Set(['governmentIdType', 'governmentIdVerified', 'faceVerified', 'verificationReference']);
  if (Object.keys(payload).some((field) => !allowedFields.has(field))) {
    throw new HttpError(400, 'KYC accepts verification metadata only; do not submit ID numbers or identity/face images');
  }
  if (!validGovernmentIdTypes.has(payload.governmentIdType)) {
    throw new HttpError(400, 'Select a valid government ID type');
  }
  if (payload.governmentIdVerified !== true || payload.faceVerified !== true) {
    throw new HttpError(400, 'Government ID and face verification must both be completed');
  }
  const verificationReference = requiredText(payload.verificationReference, 'Verification reference', 80);
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(verificationReference) || !/[A-Za-z]/.test(verificationReference)) {
    throw new HttpError(400, 'Use only a provider or verification reference, not an ID number or personal details');
  }
  return {
    governmentIdType: payload.governmentIdType,
    governmentIdVerified: true,
    faceVerified: true,
    verificationReference,
    verifiedBy: { id: verifier.id, name: verifier.name },
    verifiedAt: new Date().toISOString(),
  };
}

function validateStaffReport(payload) {
  validateObject(payload, 'Staff report');
  const statuses = new Set(['Present', 'Absent', 'Late', 'On leave']);
  if (!statuses.has(payload.status)) throw new HttpError(400, 'Select a valid attendance status');
  return {
    staffName: requiredText(payload.staffName, 'Staff name', 80),
    status: payload.status,
    notes: optionalText(payload.notes, 'Notes', 300),
    date: validateDate(payload.date),
  };
}

function validateOperation(payload) {
  validateObject(payload, 'Operation data');
  const status = requiredText(payload.status, 'Status', 40);
  if (!new Set(['Pending', 'In transit', 'In progress', 'Done']).has(status)) {
    throw new HttpError(400, 'Select a valid operation status');
  }
  return { title: requiredText(payload.title, 'Operation title', 120), status };
}

async function readJsonBody(request) {
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Content-Type must be application/json');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) throw new HttpError(413, 'Request body is too large');
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Request body must contain valid JSON');
  }
}

function rateLimitKey(request, email = '') {
  return `${request.socket.remoteAddress || 'unknown'}:${email}`;
}

function checkRateLimit(key) {
  const entry = failedAuthAttempts.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    failedAuthAttempts.delete(key);
    return;
  }
  if (entry.count >= attemptLimit) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
}

function noteFailedAttempt(key) {
  const entry = failedAuthAttempts.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    failedAuthAttempts.set(key, { count: 1, expiresAt: Date.now() + attemptWindowMs });
    return;
  }
  entry.count += 1;
}

function clearFailedAttempts(key) {
  failedAuthAttempts.delete(key);
}

function secretMatches(candidate, expected) {
  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  return candidateBuffer.length === expectedBuffer.length && timingSafeEqual(candidateBuffer, expectedBuffer);
}

function validatePermissions(payload) {
  validateObject(payload, 'Permission data');
  if (!Array.isArray(payload.permissions) || payload.permissions.some((permission) => !validPermissions.has(permission))) {
    throw new HttpError(400, 'Select valid staff permissions');
  }
  return [...new Set(payload.permissions)];
}

function createBusinessResources() {
  return {
    sales: {
      permission: 'sales', listKey: 'sales', itemKey: 'sale', list: (url) => listSales(salesLimit(url)),
      create: createSale, update: updateSale, remove: deleteSale, validate: validateSale,
    },
    expenses: {
      permission: 'expenses', listKey: 'expenses', itemKey: 'expense', list: listExpenses,
      create: createExpense, update: updateExpense, remove: deleteExpense, validate: validateExpense,
    },
    inventory: {
      permission: 'inventory', listKey: 'stockLevels', itemKey: 'stockLevel', list: listStockLevels,
      create: createStockLevel, update: updateStockLevel, remove: deleteStockLevel, validate: validateStockLevel,
    },
    products: {
      permission: 'products', listKey: 'products', itemKey: 'product', list: listStockLevels,
      create: createStockLevel, update: updateStockLevel, remove: deleteStockLevel, validate: validateStockLevel,
    },
    'staff-reports': {
      permission: 'staff', listKey: 'staffReports', itemKey: 'staffReport', list: listStaffReports,
      create: createStaffReport, update: updateStaffReport, remove: deleteStaffReport, validate: validateStaffReport,
    },
    operations: {
      permission: 'operations', listKey: 'operations', itemKey: 'operation', list: listOperations,
      create: createOperation, update: updateOperation, remove: deleteOperation, validate: validateOperation,
    },
  };
}

const resources = createBusinessResources();

async function handleAuthRequest(request, response, url) {
  const path = url.pathname;

  if (request.method === 'GET' && path === '/api/auth/setup-status') {
    sendJson(response, 200, {
      setupRequired: !hasCeoAccount(),
      setupConfigured: Boolean(configuredSetupKey),
    });
    return true;
  }

  if (request.method === 'GET' && path === '/api/auth/me') {
    sendJson(response, 200, { user: publicUser(getAuthenticatedUser(request, response)) });
    return true;
  }

  if (request.method === 'POST' && path === '/api/auth/setup') {
    if (!configuredSetupKey) throw new HttpError(503, 'CEO setup is unavailable. Set HEMS_SETUP_KEY on the API server, then restart it.');
    if (hasCeoAccount()) throw new HttpError(409, 'The CEO account has already been created');
    const body = await readJsonBody(request);
    validateObject(body, 'Setup data');
    const key = rateLimitKey(request, 'setup');
    checkRateLimit(key);
    if (typeof body.setupKey !== 'string' || !secretMatches(body.setupKey, configuredSetupKey)) {
      noteFailedAttempt(key);
      throw new HttpError(403, 'The setup key is incorrect');
    }
    const email = validateEmail(body.email);
    const password = validatePassword(body.password);
    const credentials = await hashPassword(password);
    const user = createUser({
      id: randomUUID(),
      name: requiredText(body.name, 'Name', 80),
      email,
      role: 'ceo',
      permissions: [],
      active: true,
      mustChangePassword: false,
      createdAt: new Date().toISOString(),
      ...credentials,
    });
    if (!user) throw new HttpError(409, 'The CEO account or email already exists');
    clearFailedAttempts(key);
    setSessionCookie(response, createSession(user.id));
    sendJson(response, 201, { user: publicUser(user) });
    return true;
  }

  if (request.method === 'POST' && path === '/api/auth/login') {
    const body = await readJsonBody(request);
    validateObject(body, 'Login data');
    const email = validateEmail(body.email);
    const key = rateLimitKey(request, email);
    checkRateLimit(key);
    const user = findUserByEmail(email);
    const valid = user && user.active && typeof body.password === 'string'
      && await verifyPassword(body.password, user.passwordSalt, user.passwordHash);
    if (!valid) {
      noteFailedAttempt(key);
      throw new HttpError(401, 'Email or password is incorrect');
    }
    clearFailedAttempts(key);
    setSessionCookie(response, createSession(user.id));
    sendJson(response, 200, { user: publicUser(user) });
    return true;
  }

  if (request.method === 'POST' && path === '/api/auth/logout') {
    deleteSession(getCookie(request, 'hems_session'));
    clearSessionCookie(response);
    sendJson(response, 200, { signedOut: true });
    return true;
  }

  if (request.method === 'POST' && path === '/api/auth/change-password') {
    const user = getAuthenticatedUser(request, response);
    if (!user) throw new HttpError(401, 'Please sign in to continue');
    const body = await readJsonBody(request);
    validateObject(body, 'Password data');
    if (typeof body.currentPassword !== 'string' || !await verifyPassword(body.currentPassword, user.passwordSalt, user.passwordHash)) {
      throw new HttpError(400, 'Current password is incorrect');
    }
    const password = validatePassword(body.newPassword);
    if (password === body.currentPassword) throw new HttpError(400, 'Choose a password you have not used before');
    const credentials = await hashPassword(password);
    const updatedUser = updateUserPassword(user.id, credentials.passwordSalt, credentials.passwordHash, false);
    deleteSessionsForUser(user.id);
    setSessionCookie(response, createSession(user.id));
    sendJson(response, 200, { user: publicUser(updatedUser) });
    return true;
  }

  return false;
}

async function handleUserRequest(request, response, url, currentUser) {
  if (request.method === 'GET' && url.pathname === '/api/users') {
    requireAccountAdmin(currentUser);
    const users = listUsers().filter((user) => currentUser.role === 'ceo' || user.role === 'staff');
    sendJson(response, 200, { users: users.map(publicUser) });
    return true;
  }

  if (request.method === 'POST' && url.pathname === '/api/users') {
    if (currentUser.role !== 'ceo') throw new HttpError(403, 'Only the CEO can create accounts');
    const body = await readJsonBody(request);
    validateObject(body, 'Account data');
    const role = body.role;
    if (role !== 'manager' && role !== 'staff') throw new HttpError(400, 'Account role must be Manager or Staff');
    const kyc = role === 'staff' ? validateStaffKyc(body.kyc, currentUser) : undefined;
    const temporaryPassword = randomBytes(18).toString('base64url');
    const credentials = await hashPassword(temporaryPassword);
    const user = createUser({
      id: randomUUID(),
      name: requiredText(body.name, 'Name', 80),
      email: validateEmail(body.email),
      role,
      permissions: [],
      active: true,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
      ...(kyc ? { kyc } : {}),
      ...credentials,
    });
    if (!user) throw new HttpError(409, 'An account already uses this email');
    sendJson(response, 201, { user: publicUser(user), temporaryPassword });
    return true;
  }

  const permissionsMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/permissions$/);
  if (request.method === 'PATCH' && permissionsMatch) {
    if (currentUser.role !== 'manager') throw new HttpError(403, 'Only Managers can assign staff permissions');
    const body = await readJsonBody(request);
    const permissions = validatePermissions(body);
    const user = updateStaffPermissions(permissionsMatch[1], permissions);
    if (!user) throw new HttpError(404, 'Staff account not found');
    sendJson(response, 200, { user: publicUser(user) });
    return true;
  }

  const userMatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);
  if (request.method === 'DELETE' && userMatch) {
    if (currentUser.role !== 'ceo') throw new HttpError(403, 'Only the CEO can deactivate accounts');
    const id = userMatch[1];
    const target = findUserById(id);
    if (!target || target.role === 'ceo') throw new HttpError(404, 'Account not found');
    const user = setUserActive(id, false);
    deleteSessionsForUser(id);
    sendJson(response, 200, { user: publicUser(user) });
    return true;
  }

  return false;
}

async function handleResourceRequest(request, response, url, currentUser) {
  const match = url.pathname.match(/^\/api\/(sales|expenses|inventory|products|staff-reports|operations)(?:\/([^/]+))?$/);
  if (!match) return false;

  const [, resourceName, rawId] = match;
  const resource = resources[resourceName];
  requireReadPermission(currentUser, resource.permission);

  if (request.method === 'GET') {
    const records = resource.list(url);
    if (rawId) {
      const record = records.find((item) => item.id === rawId);
      if (!record) throw new HttpError(404, 'Record not found');
      sendJson(response, 200, { [resource.itemKey]: record });
      return true;
    }
    sendJson(response, 200, { [resource.listKey]: records });
    return true;
  }

  requireManager(currentUser);
  if (request.method === 'POST' && !rawId) {
    const record = resource.create(resource.validate(await readJsonBody(request)));
    sendJson(response, 201, { [resource.itemKey]: record });
    return true;
  }
  if (request.method === 'PUT' && rawId) {
    const record = resource.update(rawId, resource.validate(await readJsonBody(request)));
    if (!record) throw new HttpError(404, 'Record not found');
    sendJson(response, 200, { [resource.itemKey]: record });
    return true;
  }
  if (request.method === 'DELETE' && rawId) {
    const record = resource.remove(rawId);
    if (!record) throw new HttpError(404, 'Record not found');
    sendJson(response, 200, { [resource.itemKey]: record });
    return true;
  }

  throw new HttpError(405, 'Method not allowed for this resource');
}

async function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  if (request.method === 'GET' && url.pathname === '/api/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }
  if (await handleAuthRequest(request, response, url)) return;

  const currentUser = requireUser(request, response);
  if (await handleUserRequest(request, response, url, currentUser)) return;

  if (request.method === 'GET' && url.pathname === '/api/dashboard') {
    if (currentUser.role === 'staff') throw new HttpError(403, 'The dashboard is available to CEO and Manager accounts');
    sendJson(response, 200, getDashboard());
    return;
  }

  if (request.method === 'GET' && url.pathname === '/api/receipts') {
    requireReadPermission(currentUser, 'sales');
    sendJson(response, 200, { receipts: listSales(100) });
    return;
  }

  if (await handleResourceRequest(request, response, url, currentUser)) return;
  throw new HttpError(404, 'API endpoint not found');
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }

    if (error instanceof HttpError) {
      sendJson(response, error.status, { error: { message: error.message } });
      return;
    }

    console.error('API request failed:', error);
    sendJson(response, 500, { error: { message: 'An unexpected server error occurred' } });
  });
});

server.listen(port, host, () => {
  if (generatedSetupKey) console.log(`One-time CEO setup key: ${configuredSetupKey}`);
  console.log(`Hustler API listening at http://${host}:${server.address().port}`);
});

server.on('error', (error) => {
  console.error('Unable to start Hustler API:', error);
  process.exitCode = 1;
});
