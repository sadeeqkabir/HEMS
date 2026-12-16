import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getZoneForState } from '../shared/nigeriaLocations.js';

const dataDirectory = process.env.HEMS_DATA_DIR || join(dirname(fileURLToPath(import.meta.url)), 'data');
const databasePath = join(dataDirectory, 'db.json');
const temporaryPath = join(dataDirectory, `db.${process.pid}.tmp`);

const seedState = {
  expensesTotal: 84500,
  staff: { present: 9, total: 11 },
  salesChangePercent: 12,
  expensesChangePercent: 4,
  netIncomeChangePercent: 18,
  weeklySales: [
    { day: 'Mon', amount: 54000 },
    { day: 'Tue', amount: 72000 },
    { day: 'Wed', amount: 60000 },
    { day: 'Thu', amount: 84000 },
    { day: 'Fri', amount: 66000 },
    { day: 'Sat', amount: 62000 },
    { day: 'Sun', amount: 90000 },
  ],
  stockLevels: [
    { id: 'stock-kilishi-56g', name: 'Kilishi 56g', count: '184 pcs', amount: 78 },
    { id: 'stock-kilishi-28g', name: 'Kilishi 28g', count: '260 pcs', amount: 64 },
    { id: 'stock-popcorn-65g', name: 'Popcorn 65g', count: '96 pcs', amount: 47 },
    { id: 'stock-popcorn-20g', name: 'Popcorn 20g', count: '310 pcs', amount: 36 },
    { id: 'stock-kuli-kuli', name: 'Kuli Kuli', count: '58 pcs', amount: 27 },
  ],
  operations: [
    { id: 'operation-kilishi', title: 'Production batch: Kilishi', status: 'Done', tone: 'success' },
    { id: 'operation-kano', title: 'Delivery to Kano', status: 'In transit', tone: 'warning' },
    { id: 'operation-staff-report', title: 'Staff report submitted', status: '9 of 11', tone: 'success' },
  ],
  expenses: [],
  staffReports: [],
  users: [],
  sales: [
    { id: 'seed-lagos', city: 'Lagos', product: 'Kilishi 56g', quantity: 40, unitPrice: 2400, total: 96000, status: 'Paid', createdAt: '2026-12-08T09:00:00.000Z' },
    { id: 'seed-kano', city: 'Kano', product: 'Popcorn 65g', quantity: 60, unitPrice: 900, total: 54000, status: 'Paid', createdAt: '2026-12-08T10:00:00.000Z' },
    { id: 'seed-abuja', city: 'Abuja', product: 'Kuli Kuli', quantity: 25, unitPrice: 1250, total: 31250, status: 'Pending', createdAt: '2026-12-08T11:00:00.000Z' },
    { id: 'seed-ibadan', city: 'Ibadan', product: 'Kilishi 28g', quantity: 80, unitPrice: 1500, total: 120000, status: 'Paid', createdAt: '2026-12-08T12:00:00.000Z' },
  ],
};

function persist(nextState) {
  mkdirSync(dataDirectory, { recursive: true });
  writeFileSync(temporaryPath, JSON.stringify(nextState, null, 2), { encoding: 'utf8', mode: 0o600 });
  renameSync(temporaryPath, databasePath);
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadState() {
  mkdirSync(dataDirectory, { recursive: true });
  if (!existsSync(databasePath)) {
    persist(copy(seedState));
  }

  let storedState;
  try {
    storedState = JSON.parse(readFileSync(databasePath, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read persisted data at ${databasePath}`, { cause: error });
  }

  if (!storedState || !Array.isArray(storedState.sales) || !Array.isArray(storedState.weeklySales)) {
    throw new Error(`Persisted data at ${databasePath} has an invalid format`);
  }

  let migrated = false;
  const state = {
    ...copy(seedState),
    ...storedState,
    expenses: Array.isArray(storedState.expenses) ? storedState.expenses : [],
    staffReports: Array.isArray(storedState.staffReports) ? storedState.staffReports : [],
    users: Array.isArray(storedState.users) ? storedState.users : [],
  };
  state.stockLevels = state.stockLevels.map((item) => {
    const zone = getZoneForState(item.state);
    const nextItem = {
      ...item,
      id: item.id || randomUUID(),
      state: zone ? item.state : '',
      zone,
    };
    if (!item.id || item.state !== nextItem.state || item.zone !== zone) migrated = true;
    return nextItem;
  });
  state.operations = state.operations.map((item) => {
    if (item.id) return item;
    migrated = true;
    return { ...item, id: randomUUID() };
  });
  if (migrated || !Array.isArray(storedState.expenses) || !Array.isArray(storedState.staffReports) || !Array.isArray(storedState.users)) {
    persist(state);
  }
  return state;
}

let state = loadState();

function save(nextState) {
  persist(nextState);
  state = nextState;
}

function updateRecord(collection, id, updates) {
  const current = state[collection].find((item) => item.id === id);
  if (!current) return null;
  const updated = { ...current, ...updates };
  save({ ...state, [collection]: state[collection].map((item) => item.id === id ? updated : item) });
  return copy(updated);
}

function removeRecord(collection, id) {
  const found = state[collection].some((item) => item.id === id);
  if (!found) return null;
  const removed = state[collection].find((item) => item.id === id);
  const nextState = { ...state, [collection]: state[collection].filter((item) => item.id !== id) };
  if (collection === 'expenses') nextState.expensesTotal -= removed.amount;
  save(nextState);
  return copy(removed);
}

export function getDashboard() {
  const salesTotal = state.sales.reduce((total, sale) => total + sale.total, 0);
  return {
    summary: {
      salesTotal,
      expensesTotal: state.expensesTotal,
      netIncome: salesTotal - state.expensesTotal,
      staffPresent: state.staff.present,
      staffTotal: state.staff.total,
      salesChangePercent: state.salesChangePercent,
      expensesChangePercent: state.expensesChangePercent,
      netIncomeChangePercent: state.netIncomeChangePercent,
    },
    weeklySales: state.weeklySales,
    stockLevels: copy(state.stockLevels),
    operations: copy(state.operations),
    recentSales: copy(state.sales.slice(0, 4)),
  };
}

export function listSales(limit = 50) {
  return copy(state.sales.slice(0, limit));
}

export function createSale({ city, product, quantity, unitPrice, status = 'Paid' }) {
  const sale = {
    id: randomUUID(),
    city,
    product,
    quantity,
    unitPrice,
    total: quantity * unitPrice,
    status,
    createdAt: new Date().toISOString(),
  };
  save({ ...state, sales: [sale, ...state.sales] });
  return copy(sale);
}

export function updateSale(id, { city, product, quantity, unitPrice, status }) {
  return updateRecord('sales', id, {
    city,
    product,
    quantity,
    unitPrice,
    total: quantity * unitPrice,
    status,
    updatedAt: new Date().toISOString(),
  });
}

export function deleteSale(id) {
  return removeRecord('sales', id);
}

export function listExpenses() {
  return copy(state.expenses);
}

export function createExpense({ category, description, amount, date }) {
  const expense = { id: randomUUID(), category, description, amount, date, createdAt: new Date().toISOString() };
  save({
    ...state,
    expenses: [expense, ...state.expenses],
    expensesTotal: state.expensesTotal + amount,
  });
  return copy(expense);
}

export function updateExpense(id, { category, description, amount, date }) {
  const current = state.expenses.find((item) => item.id === id);
  if (!current) return null;
  const updated = {
    ...current,
    category,
    description,
    amount,
    date,
    updatedAt: new Date().toISOString(),
  };
  save({
    ...state,
    expensesTotal: state.expensesTotal - current.amount + amount,
    expenses: state.expenses.map((item) => item.id === id ? updated : item),
  });
  return copy(updated);
}

export function deleteExpense(id) {
  return removeRecord('expenses', id);
}

export function listStockLevels() {
  return copy(state.stockLevels);
}

export function createStockLevel({ name, quantity, amount, state: stockState, zone }) {
  const item = { id: randomUUID(), name, count: `${quantity} pcs`, amount, state: stockState, zone };
  save({ ...state, stockLevels: [item, ...state.stockLevels] });
  return copy(item);
}

export function updateStockLevel(id, { name, quantity, amount, state: stockState, zone }) {
  return updateRecord('stockLevels', id, {
    name,
    count: `${quantity} pcs`,
    amount,
    state: stockState,
    zone,
  });
}

export function deleteStockLevel(id) {
  return removeRecord('stockLevels', id);
}

export function listStaffReports() {
  return copy(state.staffReports);
}

export function createStaffReport({ staffName, status, notes, date }) {
  const report = { id: randomUUID(), staffName, status, notes, date, createdAt: new Date().toISOString() };
  save({ ...state, staffReports: [report, ...state.staffReports] });
  return copy(report);
}

export function updateStaffReport(id, { staffName, status, notes, date }) {
  return updateRecord('staffReports', id, { staffName, status, notes, date, updatedAt: new Date().toISOString() });
}

export function deleteStaffReport(id) {
  return removeRecord('staffReports', id);
}

export function listOperations() {
  return copy(state.operations);
}

export function createOperation({ title, status }) {
  const tone = status === 'Done' ? 'success' : status === 'Pending' ? 'warning' : 'warning';
  const operation = { id: randomUUID(), title, status, tone };
  save({ ...state, operations: [operation, ...state.operations] });
  return copy(operation);
}

export function updateOperation(id, { title, status }) {
  const tone = status === 'Done' ? 'success' : 'warning';
  return updateRecord('operations', id, { title, status, tone, updatedAt: new Date().toISOString() });
}

export function deleteOperation(id) {
  return removeRecord('operations', id);
}

export function hasCeoAccount() {
  return state.users.some((user) => user.role === 'ceo');
}

export function findUserByEmail(email) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = state.users.find((item) => item.email === normalizedEmail);
  return user ? copy(user) : null;
}

export function findUserById(id) {
  const user = state.users.find((item) => item.id === id);
  return user ? copy(user) : null;
}

export function listUsers() {
  return copy(state.users);
}

export function createUser(user) {
  if (state.users.some((item) => item.email === user.email)) return null;
  if (user.role === 'ceo' && hasCeoAccount()) return null;
  save({ ...state, users: [...state.users, user] });
  return copy(user);
}

export function updateStaffPermissions(id, permissions) {
  const user = state.users.find((item) => item.id === id && item.role === 'staff');
  if (!user) return null;
  return updateRecord('users', id, { permissions });
}

export function updateUserPassword(id, passwordSalt, passwordHash, mustChangePassword = false) {
  return updateRecord('users', id, { passwordSalt, passwordHash, mustChangePassword });
}

export function setUserActive(id, active) {
  return updateRecord('users', id, { active });
}
