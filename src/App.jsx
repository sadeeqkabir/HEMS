import { useEffect, useState } from 'react';
import {
  changePassword,
  createResource,
  createUser,
  deactivateUser,
  deleteResource,
  getCurrentUser,
  getDashboard,
  getResource,
  getSales,
  getSetupStatus,
  getUsers,
  login,
  logout,
  setupCeo,
  updateResource,
  updateStaffPermissions,
} from './api.js';
import { getZoneForState, nigeriaZones } from '../shared/nigeriaLocations.js';

const navigation = [
  { label: 'Dashboard', icon: 'home', path: '/dashboard' },
  { label: 'Daily Sales', icon: 'trend', path: '/sales' },
  { label: 'Daily Expenses', icon: 'naira', path: '/expenses' },
  { label: 'Inventory', icon: 'box', path: '/inventory' },
  { label: 'Staff Daily Report', icon: 'people', path: '/staff' },
  { label: 'Daily Operations', icon: 'check', path: '/operations' },
  { label: 'Receipts', icon: 'receipt', path: '/receipts' },
  { label: 'Products & Settings', icon: 'settings', path: '/products' },
  { label: 'Team & Access', icon: 'people', path: '/team' },
];

const mobileNavigation = [
  { label: 'Overview', icon: 'home', route: 'Dashboard' },
  { label: 'Sales', icon: 'trend', route: 'Daily Sales' },
  { label: 'Expenses', icon: 'naira', route: 'Daily Expenses' },
  { label: 'Stock', icon: 'box', route: 'Inventory' },
  { label: 'Staff', icon: 'people', route: 'Staff Daily Report' },
  { label: 'Operations', icon: 'check', route: 'Daily Operations' },
  { label: 'Receipts', icon: 'receipt', route: 'Receipts' },
  { label: 'Products', icon: 'settings', route: 'Products & Settings' },
  { label: 'Team', icon: 'people', route: 'Team & Access' },
];

const formatCurrency = (amount) => `₦ ${Number(amount).toLocaleString('en-NG')}`;
const getRoute = (pathname) => navigation.find((item) => item.path === pathname) || navigation[0];
const stockLocation = (item) => item.state
  ? `${getZoneForState(item.state) || item.zone} · ${item.state}`
  : 'Location not assigned';
const moduleByRoute = {
  'Daily Sales': 'sales',
  Inventory: 'inventory',
  'Staff Daily Report': 'staff',
  'Daily Operations': 'operations',
  Receipts: 'sales',
};
const staffAccessPermissions = new Set(['sales', 'inventory', 'staff', 'operations']);

function visibleNavigation(user) {
  if (user.role !== 'staff') return navigation;
  return navigation.filter((item) => {
    const permission = moduleByRoute[item.label];
    return permission && staffAccessPermissions.has(permission) && (user.permissions || []).includes(permission);
  });
}

function handleRouteClick(event, label, onNavigate) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  onNavigate(label);
}

function Icon({ name, size = 16 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };

  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    trend: <><path d="m3 17 6-6 4 4 8-9" /><path d="M15 6h6v6" /></>,
    naira: <><path d="M7 4v16l10-16v16M5 9h14M5 15h14" /></>,
    box: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="M3 8v9l9 5 9-5V8M12 13v9" /></>,
    people: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6v1" /></>,
    check: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="m8 12 2.5 2.5L16 9" /></>,
    receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.9Z" transform="translate(-1 -2)" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    flame: <><path d="M12 22c4.5 0 7-3.1 7-7.1 0-2.5-1.3-4.7-3.5-6.7.1 2.2-1.1 3.3-2 3.7C14 7.7 12.2 4.8 9.1 2 9.4 7 5 9.3 5 14.5 5 19 7.8 22 12 22Z" /><path d="M12 22c-2.1 0-3.4-1.4-3.4-3.3 0-1.5.8-2.7 2.1-4 .2 1.2.9 1.7 1.7 1.9.4-1.1.9-1.8 1.7-2.5.2 1.6 1.3 2.3 1.3 4.2 0 2.1-1.3 3.7-3.4 3.7Z" /></>,
  };

  return <svg {...common}>{paths[name] || paths.home}</svg>;
}

function Brand({ compact = false }) {
  return (
    <div className={`brand${compact ? ' brand--compact' : ''}`} aria-label="Hustler Enterprise">
      <span className="brand__mark"><Icon name="flame" size={compact ? 27 : 36} /></span>
      <span className="brand__name">HUSTLER<span>ENTERPRISE</span></span>
    </div>
  );
}

function roleLabel(role) {
  if (role === 'ceo') return 'CEO';
  if (role === 'manager') return 'Admin / Manager';
  return 'Staff';
}

function Sidebar({ active, user, items, onNavigate, onSignOut }) {
  return (
    <aside className="sidebar">
      <Brand />
      <nav className="side-nav" aria-label="Main navigation">
        {items.map((item) => (
          <a
            className={`side-nav__item${active === item.label ? ' is-active' : ''}`}
            href={item.path}
            aria-current={active === item.label ? 'page' : undefined}
            key={item.label}
            onClick={(event) => handleRouteClick(event, item.label, onNavigate)}
          >
            <Icon name={item.icon} size={15} />
            <span>{item.label}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar__account">
        <div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div>
        <div><strong>{user.name}</strong><span>{roleLabel(user.role)}</span></div>
        <button className="sign-out-button" onClick={onSignOut}>Sign out</button>
      </div>
    </aside>
  );
}

function MetricCard({ label, value, note, positive, icon }) {
  return (
    <article className="metric-card">
      <div className="metric-card__top">
        <span>{label}</span>
        {icon && <span className="metric-card__icon"><Icon name={icon} size={15} /></span>}
      </div>
      <strong className="metric-card__value">{value}</strong>
      <span className={`metric-card__note${positive ? ' is-positive' : ' is-negative'}`}>
        <span aria-hidden="true">{positive ? '▲' : '▲'}</span> {note}
      </span>
    </article>
  );
}

function WeeklySales({ sales }) {
  const maxAmount = Math.max(...sales.map((item) => item.amount), 1);
  return (
    <section className="panel weekly-panel" id="sales">
      <div className="panel__heading">
        <h2>Sales this week</h2>
        <span className="sample-tag">Sample data</span>
      </div>
      <div className="chart" aria-label="Weekly sales bar chart">
        {sales.map((bar, index) => (
          <div className="chart__column" key={bar.day}>
            <div className={`chart__bar${index === sales.length - 1 ? ' chart__bar--highlight' : ''}`} style={{ height: `${Math.max(20, (bar.amount / maxAmount) * 96)}%` }} />
            <span>{bar.day}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function StockPanel({ stockLevels, onNavigate, detailed = false }) {
  return (
    <section className={`panel stock-panel${detailed ? ' stock-panel--detailed' : ''}`} id="inventory">
      <div className="panel__heading">
        <h2>{detailed ? 'Current product stock' : 'Stock levels'}</h2>
        {!detailed && <button className="text-button" onClick={() => onNavigate('Inventory')}>View inventory</button>}
      </div>
      <div className="stock-list">
        {stockLevels.map((item) => (
          <div className="stock-row" key={item.name}>
            <div className="stock-row__top">
              <span>{item.name}<small>{stockLocation(item)}</small></span>
              <span>{item.count}</span>
            </div>
            <div className="stock-track"><span style={{ width: `${item.amount}%` }} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SuppliesPanel({ sales }) {
  return (
    <section className="panel supplies-panel">
      <div className="panel__heading"><h2>Recent supplies</h2><button className="text-button">Print receipt</button></div>
      <div className="supplies-list">
        {sales.slice(0, 4).map((item) => (
          <div className="supply-row" key={item.id}>
            <div><strong>{item.city}</strong><span>{item.product} × {item.quantity}</span></div>
            <div className="supply-row__amount"><strong>{formatCurrency(item.total)}</strong><span className={`status status--${item.status.toLowerCase()}`}>{item.status}</span></div>
          </div>
        ))}
      </div>
    </section>
  );
}

function OperationsPanel({ operations, onNavigate, detailed = false }) {
  return (
    <section className={`panel operations-panel${detailed ? ' operations-panel--detailed' : ''}`} id="operations">
      <div className="panel__heading">
        <h2>Operations today</h2>
        {!detailed && <button className="text-button" onClick={() => onNavigate('Daily Operations')}>View all</button>}
      </div>
      <div className="operation-list">
        {operations.map((item) => (
          <div className="operation-row" key={item.title}>
            <span>{item.title}</span><span className={`status status--${item.tone}`}>{item.status}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function MobileShortcuts({ onNavigate }) {
  const shortcuts = [
    { label: 'Sales', icon: 'trend', target: 'Daily Sales' },
    { label: 'Expenses', icon: 'naira', target: 'Daily Expenses' },
    { label: 'Inventory', icon: 'box', target: 'Inventory' },
    { label: 'Staff', icon: 'people', target: 'Staff Daily Report' },
    { label: 'Operations', icon: 'check', target: 'Daily Operations' },
    { label: 'Receipts', icon: 'receipt', target: 'Receipts' },
  ];

  return (
    <section className="shortcuts" aria-label="Quick links">
      {shortcuts.map((shortcut) => (
        <button className="shortcut" key={shortcut.label} onClick={() => onNavigate(shortcut.target)}>
          <Icon name={shortcut.icon} size={17} /><span>{shortcut.label}</span>
        </button>
      ))}
    </section>
  );
}

function PageIntro({ title, description, action }) {
  return (
    <section className="page-intro">
      <div><h2>{title}</h2><p>{description}</p></div>
      {action}
    </section>
  );
}

function EmptyState({ children }) {
  return <div className="empty-state">{children}</div>;
}

function AppearanceSettings({ theme, onThemeChange }) {
  return (
    <section className="panel appearance-panel">
      <div className="panel__heading">
        <div>
          <h2>Appearance</h2>
          <p>Choose how Hustler Enterprise looks on this device.</p>
        </div>
      </div>
      <label className="theme-toggle">
        <span>
          <strong>Dark mode</strong>
          <small>Use a darker background throughout the dashboard.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="Enable dark mode"
          checked={theme === 'dark'}
          onChange={(event) => onThemeChange(event.target.checked ? 'dark' : 'light')}
        />
      </label>
    </section>
  );
}

const stockFields = [
  { name: 'name', label: 'Product name', type: 'text', defaultValue: '' },
  { name: 'quantity', label: 'Quantity (units)', type: 'number', min: 0, defaultValue: 0 },
  { name: 'amount', label: 'Stock level (%)', type: 'number', min: 0, max: 100, defaultValue: 0 },
  { name: 'state', label: 'State / FCT', type: 'state', defaultValue: '' },
];

const resourcePages = {
  'Daily Sales': {
    resource: 'sales', dataKey: 'sales', title: 'Daily sales',
    description: 'Review transactions and record or correct sales.',
    primary: (record) => record.city,
    secondary: (record) => `${record.product} × ${record.quantity} · ${new Date(record.createdAt).toLocaleString('en-NG')}`,
    value: (record) => formatCurrency(record.total),
    fields: [
      { name: 'city', label: 'Destination', type: 'text', defaultValue: '' },
      { name: 'product', label: 'Product', type: 'select', options: ['Kilishi 56g', 'Kilishi 28g', 'Popcorn 65g', 'Popcorn 20g', 'Kuli Kuli'], defaultValue: 'Kilishi 56g' },
      { name: 'quantity', label: 'Quantity', type: 'number', min: 1, defaultValue: 1 },
      { name: 'unitPrice', label: 'Unit price (₦)', type: 'number', min: 0, defaultValue: 0 },
      { name: 'status', label: 'Payment status', type: 'select', options: ['Paid', 'Pending'], defaultValue: 'Paid' },
    ],
  },
  'Daily Expenses': {
    resource: 'expenses', dataKey: 'expenses', title: 'Daily expenses',
    description: 'Track costs and correct expense records.',
    primary: (record) => record.category,
    secondary: (record) => `${record.description} · ${record.date}`,
    value: (record) => formatCurrency(record.amount),
    fields: [
      { name: 'category', label: 'Category', type: 'select', options: ['Supplies', 'Transport', 'Utilities', 'Payroll', 'Rent', 'Other'], defaultValue: 'Supplies' },
      { name: 'description', label: 'Description', type: 'text', defaultValue: '' },
      { name: 'amount', label: 'Amount (₦)', type: 'number', min: 1, defaultValue: 1 },
      { name: 'date', label: 'Date', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
    ],
  },
  Inventory: {
    resource: 'inventory', dataKey: 'stockLevels', title: 'Inventory',
    description: 'Track product quantities by Nigerian geopolitical zone and state.',
    primary: (record) => record.name,
    secondary: (record) => `${record.count} in stock · ${stockLocation(record)}`,
    value: (record) => `${record.amount}%`,
    fields: stockFields,
    toForm: (record) => ({ ...record, quantity: Number.parseInt(record.count, 10) || 0 }),
  },
  'Staff Daily Report': {
    resource: 'staff-reports', dataKey: 'staffReports', title: 'Staff daily report',
    description: 'Record attendance and maintain daily staff reports.',
    primary: (record) => record.staffName,
    secondary: (record) => `${record.status} · ${record.date}${record.notes ? ` · ${record.notes}` : ''}`,
    value: (record) => record.status,
    fields: [
      { name: 'staffName', label: 'Staff name', type: 'text', defaultValue: '' },
      { name: 'status', label: 'Attendance', type: 'select', options: ['Present', 'Absent', 'Late', 'On leave'], defaultValue: 'Present' },
      { name: 'notes', label: 'Notes', type: 'text', defaultValue: '' },
      { name: 'date', label: 'Date', type: 'date', defaultValue: new Date().toISOString().slice(0, 10) },
    ],
  },
  'Daily Operations': {
    resource: 'operations', dataKey: 'operations', title: 'Daily operations',
    description: 'Maintain production, delivery, and operations updates.',
    primary: (record) => record.title,
    secondary: (record) => record.updatedAt ? `Updated ${new Date(record.updatedAt).toLocaleString('en-NG')}` : 'Operations update',
    value: (record) => record.status,
    fields: [
      { name: 'title', label: 'Operation', type: 'text', defaultValue: '' },
      { name: 'status', label: 'Status', type: 'select', options: ['Pending', 'In transit', 'In progress', 'Done'], defaultValue: 'Pending' },
    ],
  },
  Receipts: {
    resource: 'sales', dataKey: 'sales', title: 'Receipts',
    description: 'Review recorded sales and print this receipts report.',
    primary: (record) => record.city,
    secondary: (record) => `${record.product} × ${record.quantity} · ${new Date(record.createdAt).toLocaleString('en-NG')}`,
    value: (record) => formatCurrency(record.total),
    fields: [
      { name: 'city', label: 'Destination', type: 'text', defaultValue: '' },
      { name: 'product', label: 'Product', type: 'select', options: ['Kilishi 56g', 'Kilishi 28g', 'Popcorn 65g', 'Popcorn 20g', 'Kuli Kuli'], defaultValue: 'Kilishi 56g' },
      { name: 'quantity', label: 'Quantity', type: 'number', min: 1, defaultValue: 1 },
      { name: 'unitPrice', label: 'Unit price (₦)', type: 'number', min: 0, defaultValue: 0 },
      { name: 'status', label: 'Payment status', type: 'select', options: ['Paid', 'Pending'], defaultValue: 'Paid' },
    ],
  },
  'Products & Settings': {
    resource: 'inventory', dataKey: 'stockLevels', title: 'Products & settings',
    description: 'Review product listings and correct their stock details.',
    primary: (record) => record.name,
    secondary: (record) => `${record.count} in stock · ${stockLocation(record)}`,
    value: (record) => `${record.amount}%`,
    fields: stockFields,
    toForm: (record) => ({ ...record, quantity: Number.parseInt(record.count, 10) || 0 }),
  },
};

function RecordModal({ page, record, onClose, onSave }) {
  const [values, setValues] = useState(() => {
    const source = record ? (page.toForm ? page.toForm(record) : record) : {};
    return Object.fromEntries(page.fields.map((field) => [field.name, source[field.name] ?? field.defaultValue]));
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave(values);
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="sale-modal" onSubmit={submit}>
        <div className="sale-modal__heading">
          <div><span className="eyebrow">{page.title.toUpperCase()}</span><h2>{record ? 'Edit record' : 'Add record'}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><Icon name="close" /></button>
        </div>
        {page.fields.map((field) => (
          <label key={field.name}>{field.label}
            {field.type === 'select'
              ? <select required value={values[field.name]} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}>
                {field.options.map((option) => <option key={option}>{option}</option>)}
              </select>
              : field.type === 'state'
                ? <select required value={values[field.name]} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}>
                  <option value="">Select a state or FCT</option>
                  {Object.entries(nigeriaZones).map(([zone, states]) => (
                    <optgroup key={zone} label={zone}>
                      {states.map((state) => <option key={state} value={state}>{state}</option>)}
                    </optgroup>
                  ))}
                </select>
              : <input
                type={field.type}
                min={field.min}
                max={field.max}
                required={field.name !== 'notes'}
                value={values[field.name]}
                onChange={(event) => setValues((current) => ({ ...current, [field.name]: field.type === 'number' ? event.target.value === '' ? '' : Number(event.target.value) : event.target.value }))}
              />}
          </label>
        ))}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button sale-modal__submit" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save record'}</button>
      </form>
    </div>
  );
}

function ResourcePage({ route, records, loading, error, editable, onAdd, onEdit, onDelete, onPrint, theme, onThemeChange }) {
  const page = resourcePages[route.label];
  const isSales = page.resource === 'sales';
  const isExpenses = page.resource === 'expenses';
  const isInventory = page.resource === 'inventory';
  const [selectedZone, setSelectedZone] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const filteredRecords = isInventory ? records.filter((record) => (
    (!selectedZone || getZoneForState(record.state) === selectedZone)
    && (!selectedState || record.state === selectedState)
  )) : records;
  const total = filteredRecords.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const unitCount = filteredRecords.reduce((sum, item) => sum + (Number.parseInt(item.count, 10) || 0), 0);
  const showPrint = route.label === 'Receipts';

  return (
    <div className="route-page">
      <PageIntro
        title={page.title}
        description={page.description}
        action={<div className="page-actions">
          {showPrint && <button className="outline-button" onClick={onPrint}><Icon name="receipt" size={15} /> Print report</button>}
          {editable && <button className="primary-button" onClick={onAdd}><Icon name="plus" size={15} /> Add record</button>}
        </div>}
      />
      <div className="route-metrics">
        <MetricCard label="Records" value={loading ? '…' : records.length} note={page.title} positive />
        <MetricCard
          label={isSales ? 'Recorded sales' : isExpenses ? 'Recorded expenses' : isInventory ? 'Units in stock' : 'Records'}
          value={isSales ? formatCurrency(total) : isExpenses ? formatCurrency(records.reduce((sum, item) => sum + item.amount, 0)) : isInventory ? unitCount.toLocaleString('en-NG') : records.length}
          note={isSales || isExpenses ? 'Across visible records' : isInventory ? 'Across tracked products' : 'In this section'}
          positive
        />
      </div>
      {!editable && <div className="read-only-note">You have view-only access to this section.</div>}
      <section className="panel sales-records">
        <div className="panel__heading">
          <h2>{route.label === 'Receipts' ? 'Receipts' : 'Records'}</h2>
          {isInventory && <div className="stock-filters">
            <label>Zone
              <select value={selectedZone} onChange={(event) => {
                setSelectedZone(event.target.value);
                setSelectedState('');
              }}>
                <option value="">All zones</option>
                {Object.keys(nigeriaZones).map((zone) => <option key={zone}>{zone}</option>)}
              </select>
            </label>
            <label>State
              <select value={selectedState} onChange={(event) => setSelectedState(event.target.value)}>
                <option value="">All states</option>
                {(selectedZone ? nigeriaZones[selectedZone] : Object.values(nigeriaZones).flat())
                  .map((state) => <option key={state}>{state}</option>)}
              </select>
            </label>
          </div>}
          {!loading && !error && <span className="sample-tag">{filteredRecords.length} recorded</span>}
        </div>
        {loading ? <EmptyState>Loading records…</EmptyState>
          : error ? <EmptyState>{error}</EmptyState>
            : filteredRecords.length === 0 ? <EmptyState>{records.length ? 'No stock matches this zone and state.' : 'No records have been added yet.'}</EmptyState>
              : <div className="sales-record-list">
                {filteredRecords.map((record) => (
                  <article className="sales-record" key={record.id}>
                    <div className="sales-record__details">
                      <strong>{page.primary(record)}</strong>
                      <span>{page.secondary(record)}</span>
                    </div>
                    <div className="sales-record__amount">
                      <strong>{page.value(record)}</strong>
                      {editable && <div className="record-actions">
                        <button className="text-button" onClick={() => onEdit(record)}>Edit</button>
                        <button className="text-button record-delete" onClick={() => onDelete(record)}>Delete</button>
                      </div>}
                    </div>
                  </article>
                ))}
              </div>}
      </section>
      {route.label === 'Products & Settings' && <AppearanceSettings theme={theme} onThemeChange={onThemeChange} />}
    </div>
  );
}

function PageContent(props) {
  return <ResourcePage {...props} />;
}

const staffPermissions = [
  ['sales', 'Sales and receipts'],
  ['inventory', 'Inventory'],
  ['staff', 'Staff reports'],
  ['operations', 'Operations'],
];

function TeamPage({ user, users, loading, error, temporaryPassword, onCreate, onPermissions, onDeactivate, updating }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');
  const [governmentIdType, setGovernmentIdType] = useState('');
  const [verificationReference, setVerificationReference] = useState('');
  const [governmentIdVerified, setGovernmentIdVerified] = useState(false);
  const [faceVerified, setFaceVerified] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const canCreate = user.role === 'ceo';

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await onCreate({
        name,
        email,
        role,
        ...(role === 'staff' ? {
          kyc: {
            governmentIdType,
            verificationReference,
            governmentIdVerified,
            faceVerified,
          },
        } : {}),
      });
      setName('');
      setEmail('');
      setRole('staff');
      setGovernmentIdType('');
      setVerificationReference('');
      setGovernmentIdVerified(false);
      setFaceVerified(false);
    } catch (createError) {
      setFormError(createError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="route-page">
      <PageIntro title="Team & access" description="Create company accounts and manage staff access." />
      {canCreate ? <section className="panel team-create">
        <div className="panel__heading"><h2>Create an Admin / Manager or Staff account</h2></div>
        <form className="team-create__form" onSubmit={submit}>
          <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} /></label>
          <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
          <label>Role<select value={role} onChange={(event) => setRole(event.target.value)}><option value="manager">Admin / Manager</option><option value="staff">Staff</option></select></label>
          {role === 'staff' && <fieldset className="kyc-register">
            <legend>Required Staff KYC verification</legend>
            <p>Verify the original government ID and compare the person with a live face check outside this app. Do not enter ID numbers or upload ID/selfie images.</p>
            <label>Government ID type
              <select value={governmentIdType} onChange={(event) => setGovernmentIdType(event.target.value)} required>
                <option value="">Select ID type</option>
                <option>National Identification Number (NIN)</option>
                <option>Voter identification card</option>
                <option>International passport</option>
                <option>Driver licence</option>
              </select>
            </label>
            <label>Verification reference
              <input
                value={verificationReference}
                onChange={(event) => setVerificationReference(event.target.value)}
                placeholder="Non-sensitive provider/check reference"
                required
                maxLength={80}
                autoComplete="off"
              />
            </label>
            <label className="kyc-check">
              <input type="checkbox" checked={governmentIdVerified} onChange={(event) => setGovernmentIdVerified(event.target.checked)} required />
              <span>Government ID checked and verified</span>
            </label>
            <label className="kyc-check">
              <input type="checkbox" checked={faceVerified} onChange={(event) => setFaceVerified(event.target.checked)} required />
              <span>Face match/liveness check completed and verified</span>
            </label>
          </fieldset>}
          <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create account'}</button>
        </form>
        {formError && <p className="form-error team-form-error" role="alert">{formError}</p>}
        <p className="kyc-privacy-note">This register stores verification type, completion status, checker, date, and reference only. Keep ID numbers and biometric media with your approved verification provider.</p>
        {temporaryPassword && <div className="temporary-password" role="status">
          <strong>One-time temporary password</strong>
          <p>Share this with the new user now. It will not be shown again.</p>
          <code>{temporaryPassword}</code>
        </div>}
      </section> : <div className="read-only-note">Only the CEO can create accounts. You can assign access to Staff.</div>}

      <section className="panel">
        <div className="panel__heading"><h2>Accounts</h2>{!loading && !error && <span className="sample-tag">{users.length} accounts</span>}</div>
        {loading ? <EmptyState>Loading accounts…</EmptyState>
          : error ? <EmptyState>{error}</EmptyState>
            : users.length === 0 ? <EmptyState>No team accounts have been created.</EmptyState>
              : <div className="team-list">
                {users.filter((member) => member.role !== 'ceo').map((member) => (
                  <article className="team-member" key={member.id}>
                    <div className="team-member__identity">
                      <span className="avatar">{member.name.slice(0, 1).toUpperCase()}</span>
                      <div><strong>{member.name}</strong><span>{member.email} · {roleLabel(member.role)}{!member.active ? ' · Deactivated' : ''}</span></div>
                    </div>
                    {member.role === 'staff' && <div className="team-kyc">
                      {member.kyc?.governmentIdVerified && member.kyc?.faceVerified
                        ? <><strong>KYC complete</strong><span>{member.kyc.governmentIdType} · ref {member.kyc.verificationReference}</span><span>Checked by {member.kyc.verifiedBy?.name || 'Admin'} · {new Date(member.kyc.verifiedAt).toLocaleDateString('en-NG')}</span></>
                        : <strong className="team-kyc__missing">KYC record missing</strong>}
                    </div>}
                    {member.role === 'staff' && user.role === 'manager' && <fieldset className="permission-list" disabled={!member.active || updating.includes(member.id)}>
                      <legend>Staff page access</legend>
                      {staffPermissions.map(([permission, label]) => (
                        <label key={permission}>
                          <input
                            type="checkbox"
                            checked={(member.permissions || []).includes(permission)}
                            disabled={!member.active}
                            onChange={(event) => onPermissions(member, permission, event.target.checked)}
                          />
                          {label}
                        </label>
                      ))}
                    </fieldset>}
                    {member.role === 'staff' && user.role === 'ceo' && <span className="team-member__hint">{(member.permissions || []).length} page permissions</span>}
                    {canCreate && member.active && <button className="text-button record-delete" onClick={() => onDeactivate(member)}>Deactivate</button>}
                  </article>
                ))}
              </div>}
      </section>
    </div>
  );
}

function ProductFeature() {
  const postUrl = 'https://www.instagram.com/p/Dfcaq4pNDcY/';

  return (
    <section className="product-feature" aria-labelledby="product-feature-title">
      <div className="product-feature__copy">
        <span className="eyebrow">FEATURED PRODUCT</span>
        <h2 id="product-feature-title">Hustler Kilishi</h2>
        <p>Spicy, savoury, authentic beef snack.</p>
        <a href={postUrl} target="_blank" rel="noreferrer">View the Instagram post</a>
      </div>
      <div className="product-feature__embed">
        <iframe
          title="Hustler Kilishi product photo on Instagram"
          src={`${postUrl}embed/`}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </section>
  );
}

function AuthForm({ mode, error, submitting, onSubmit }) {
  const [values, setValues] = useState({});
  const setup = mode === 'setup';
  const passwordChange = mode === 'password';

  function submit(event) {
    event.preventDefault();
    onSubmit(values);
  }

  const update = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const title = setup ? 'Set up your business' : passwordChange ? 'Set a new password' : 'Welcome back';

  return (
    <form className="auth-card" onSubmit={submit}>
      <Brand compact />
      <span className="eyebrow">HUSTLER ENTERPRISE</span>
      <h1>{title}</h1>
      <p>{setup
        ? 'Enter the one-time setup key from the API terminal to create the CEO account.'
        : passwordChange
          ? 'Your temporary password must be replaced before continuing.'
          : 'Sign in with the account created for you.'}</p>
      {setup && <>
        <label>One-time setup key
          <input type="password" autoComplete="off" value={values.setupKey || ''} onChange={update('setupKey')} required />
        </label>
        <label>Your name<input autoComplete="name" value={values.name || ''} onChange={update('name')} required maxLength={80} /></label>
        <label>Email address<input type="email" autoComplete="email" value={values.email || ''} onChange={update('email')} required /></label>
        <label>Password<input type="password" autoComplete="new-password" value={values.password || ''} onChange={update('password')} required minLength={12} maxLength={128} /></label>
      </>}
      {!setup && !passwordChange && <>
        <label>Email address<input type="email" autoComplete="username" value={values.email || ''} onChange={update('email')} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={values.password || ''} onChange={update('password')} required /></label>
      </>}
      {passwordChange && <>
        <label>Temporary/current password<input type="password" autoComplete="current-password" value={values.currentPassword || ''} onChange={update('currentPassword')} required /></label>
        <label>New password<input type="password" autoComplete="new-password" value={values.newPassword || ''} onChange={update('newPassword')} required minLength={12} maxLength={128} /></label>
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button auth-submit" type="submit" disabled={submitting}>{submitting ? 'Please wait…' : setup ? 'Create CEO account' : passwordChange ? 'Update password' : 'Sign in'}</button>
    </form>
  );
}

function AuthNotice({ message, onRetry }) {
  return (
    <main className="auth-shell grid min-h-screen place-items-center bg-[var(--cream)] p-6">
      <section className="auth-card">
        <Brand compact />
        <h1>Account access</h1>
        <p>{message}</p>
        {onRetry && <button className="primary-button auth-submit" onClick={onRetry}>Try again</button>}
      </section>
    </main>
  );
}

function DashboardApp({ user, onSignOut }) {
  const items = visibleNavigation(user);
  const availableInitialRoute = items.find((item) => item.path === window.location.pathname) || items[0] || navigation[0];
  const [currentRoute, setCurrentRoute] = useState(availableInitialRoute);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(user.role !== 'staff');
  const [dashboardError, setDashboardError] = useState('');
  const [records, setRecords] = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState('');
  const [recordModal, setRecordModal] = useState(null);
  const [teamUsers, setTeamUsers] = useState([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamError, setTeamError] = useState('');
  const [teamUpdating, setTeamUpdating] = useState([]);
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [apiError, setApiError] = useState('');
  const [theme, setTheme] = useState(() => window.localStorage.getItem('hems-theme') === 'dark' ? 'dark' : 'light');
  const isDashboard = currentRoute.label === 'Dashboard';
  const canEdit = user.role === 'manager';
  const page = resourcePages[currentRoute.label];

  async function refreshDashboard() {
    if (user.role === 'staff') return;
    setDashboardLoading(true);
    setDashboardError('');
    try {
      setDashboard(await getDashboard());
    } catch (error) {
      setDashboardError(error.message);
    } finally {
      setDashboardLoading(false);
    }
  }

  async function refreshRecords(targetPage) {
    if (!targetPage) return;
    setRecordsLoading(true);
    setRecordsError('');
    try {
      const path = targetPage.resource === 'sales' ? 'sales?limit=100' : targetPage.resource;
      const payload = await getResource(path);
      setRecords(payload[targetPage.dataKey]);
    } catch (error) {
      setRecordsError(error.message);
    } finally {
      setRecordsLoading(false);
    }
  }

  async function refreshTeam() {
    setTeamLoading(true);
    setTeamError('');
    try {
      const { users } = await getUsers();
      setTeamUsers(users);
    } catch (error) {
      setTeamError(error.message);
    } finally {
      setTeamLoading(false);
    }
  }

  useEffect(() => {
    refreshDashboard();
  }, [user.id]);

  useEffect(() => {
    if (window.location.pathname !== currentRoute.path) window.history.replaceState({}, '', currentRoute.path);
    function syncRoute() {
      const candidate = items.find((item) => item.path === window.location.pathname) || items[0] || navigation[0];
      setCurrentRoute(candidate);
      setRecordModal(null);
    }
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    document.title = currentRoute.label === 'Dashboard'
      ? 'Hustler Enterprise · Dashboard'
      : `${currentRoute.label} · Hustler Enterprise`;
  }, [currentRoute.label]);

  useEffect(() => {
    window.localStorage.setItem('hems-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (page) refreshRecords(page);
    else setRecords([]);
  }, [currentRoute.label]);

  useEffect(() => {
    if (currentRoute.label === 'Team & Access') refreshTeam();
  }, [currentRoute.label]);

  function navigate(label) {
    const nextRoute = items.find((item) => item.label === label);
    if (!nextRoute) return;
    if (window.location.pathname !== nextRoute.path) window.history.pushState({}, '', nextRoute.path);
    setCurrentRoute(nextRoute);
    setRecordModal(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openNewRecord(targetPage = page) {
    if (targetPage && canEdit) setRecordModal({ page: targetPage, record: null });
  }

  async function saveRecord(values) {
    const { page: targetPage, record } = recordModal;
    if (record) await updateResource(targetPage.resource, record.id, values);
    else await createResource(targetPage.resource, values);
    await refreshRecords(targetPage);
    if (user.role !== 'staff') await refreshDashboard();
    setApiError('');
  }

  async function removeRecord(record) {
    if (!window.confirm(`Delete "${page.primary(record)}"? This cannot be undone.`)) return;
    try {
      await deleteResource(page.resource, record.id);
      await refreshRecords(page);
      if (user.role !== 'staff') await refreshDashboard();
      setApiError('');
    } catch (error) {
      setApiError(error.message);
    }
  }

  async function exportReport() {
    try {
      const { sales } = await getSales();
      const rows = [['Location', 'Product', 'Quantity', 'Unit price', 'Total', 'Status', 'Created at'], ...sales.map((item) => [item.city, item.product, item.quantity, item.unitPrice, item.total, item.status, item.createdAt])];
      const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(',')).join('\n');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      link.download = 'hustler-sales-report.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 0);
      setApiError('');
    } catch (error) {
      setApiError(error.message);
    }
  }

  async function addTeamMember(details) {
    const result = await createUser(details);
    setTemporaryPassword(result.temporaryPassword);
    await refreshTeam();
  }

  async function changePermissions(member, permission, enabled) {
    const current = teamUsers.find((item) => item.id === member.id) || member;
    const permissions = new Set(current.permissions || []);
    if (enabled) permissions.add(permission);
    else permissions.delete(permission);
    setTeamUpdating((currentIds) => [...currentIds, member.id]);
    setTeamError('');
    try {
      const { user: updated } = await updateStaffPermissions(member.id, [...permissions]);
      setTeamUsers((currentUsers) => currentUsers.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      setTeamError(error.message);
    } finally {
      setTeamUpdating((currentIds) => currentIds.filter((id) => id !== member.id));
    }
  }

  async function disableAccount(member) {
    if (!window.confirm(`Deactivate ${member.name}'s account? They will lose access immediately.`)) return;
    try {
      const { user: updated } = await deactivateUser(member.id);
      setTeamUsers((currentUsers) => currentUsers.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      setTeamError(error.message);
    }
  }

  async function signOut() {
    try {
      await onSignOut();
    } catch (error) {
      setApiError(error.message);
    }
  }

  const currentMobileNavigation = mobileNavigation.filter((item) => items.some((route) => route.label === item.route));

  return (
    <div className="app-shell min-h-screen bg-[var(--cream)] text-[#281d1b]" data-theme={theme}>
      <Sidebar active={currentRoute.label} user={user} items={items} onNavigate={navigate} onSignOut={signOut} />
      <main className="main-content" id="top">
        <header className="desktop-header">
          <div>
            <span className="eyebrow">{user.role === 'manager' ? 'Admin / Manager · can add & edit' : `${roleLabel(user.role)} · view access`}</span>
            <h1>{isDashboard ? 'DAILY OVERVIEW' : currentRoute.label.toUpperCase()}</h1>
            <span className="header-date">{new Date().toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
          <div className="header-actions">
            {(isDashboard || currentRoute.label === 'Daily Sales' || currentRoute.label === 'Receipts') && <button className="outline-button" onClick={exportReport}><Icon name="download" size={14} /> Export report</button>}
            {canEdit && isDashboard && <button className="primary-button" onClick={() => openNewRecord(resourcePages['Daily Sales'])}><Icon name="plus" size={15} /> New sale</button>}
            <button className="sign-out-button sign-out-button--header" onClick={signOut}>Sign out</button>
          </div>
        </header>

        {apiError && <div className="api-banner" role="alert">{apiError}</div>}
        <section className="mobile-hero">
          <div className="mobile-hero__top">
            <Brand compact />
            <div className={isDashboard ? 'mobile-hero__date' : 'mobile-hero__route'}>
              {isDashboard ? <><span>{new Date().toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}</span><br /><strong>{user.name}</strong></> : <strong>{currentRoute.label}</strong>}
            </div>
            <button className="mobile-sign-out" onClick={signOut}>Sign out</button>
          </div>
          {isDashboard && dashboard && <div className="mobile-hero__metric">
            <span>Today's sales</span>
            <strong>{formatCurrency(dashboard.summary.salesTotal)}</strong>
            <small><span>▲</span> {dashboard.summary.salesChangePercent}% vs yesterday</small>
          </div>}
        </section>

        {isDashboard ? dashboard ? <>
          <ProductFeature />
          <section className="metric-grid" aria-label="Business summary">
            <MetricCard label="Today's sales" value={formatCurrency(dashboard.summary.salesTotal)} note={`${dashboard.summary.salesChangePercent}% vs yesterday`} positive />
            <MetricCard label="Today's expenses" value={formatCurrency(dashboard.summary.expensesTotal)} note={`${dashboard.summary.expensesChangePercent}% vs yesterday`} />
            <MetricCard label="Net income" value={formatCurrency(dashboard.summary.netIncome)} note={`${dashboard.summary.netIncomeChangePercent}% vs yesterday`} positive />
            <MetricCard label="Staff present" value={`${dashboard.summary.staffPresent} / ${dashboard.summary.staffTotal}`} note={`${dashboard.summary.staffTotal - dashboard.summary.staffPresent} on leave`} positive />
          </section>
          <MobileShortcuts onNavigate={navigate} />
          <div className="dashboard-grid">
            <WeeklySales sales={dashboard.weeklySales} />
            <StockPanel stockLevels={dashboard.stockLevels} onNavigate={navigate} />
            <SuppliesPanel sales={dashboard.recentSales} />
            <OperationsPanel operations={dashboard.operations} onNavigate={navigate} />
          </div>
        </> : <section className="api-state" role={dashboardError ? 'alert' : 'status'}>
          <strong>{dashboardLoading ? 'Loading dashboard…' : 'Could not load dashboard'}</strong>
          {dashboardError && <><p>{dashboardError}</p><button className="primary-button" onClick={refreshDashboard}>Try again</button></>}
        </section> : currentRoute.label === 'Team & Access' ? <TeamPage
          user={user}
          users={teamUsers}
          loading={teamLoading}
          error={teamError}
          temporaryPassword={temporaryPassword}
          onCreate={addTeamMember}
          onPermissions={changePermissions}
          onDeactivate={disableAccount}
          updating={teamUpdating}
        /> : <PageContent
          route={currentRoute}
          records={records}
          loading={recordsLoading}
          error={recordsError}
          editable={canEdit}
          onAdd={() => openNewRecord()}
          onEdit={(record) => setRecordModal({ page, record })}
          onDelete={removeRecord}
          onPrint={() => window.print()}
          theme={theme}
          onThemeChange={setTheme}
        />}

        <footer className="site-footer">
          <span>© {new Date().getFullYear()} Hustler Enterprise Management System</span>
          <span>Built for better business.</span>
        </footer>
      </main>

      <nav className="mobile-nav" aria-label="Quick navigation">
        {currentMobileNavigation.map((item) => {
          const route = items.find((candidate) => candidate.label === item.route);
          return <a
            className={`mobile-nav__item${currentRoute.label === item.route ? ' is-active' : ''}`}
            href={route.path}
            aria-current={currentRoute.label === item.route ? 'page' : undefined}
            key={item.label}
            onClick={(event) => handleRouteClick(event, item.route, navigate)}
          >
            <Icon name={item.icon} size={17} /><span>{item.label}</span>
          </a>;
        })}
      </nav>
      {recordModal && <RecordModal
        key={`${recordModal.page.resource}-${recordModal.record?.id || 'new'}`}
        page={recordModal.page}
        record={recordModal.record}
        onClose={() => setRecordModal(null)}
        onSave={saveRecord}
      />}
    </div>
  );
}

function App() {
  const [phase, setPhase] = useState('loading');
  const [setupConfigured, setSetupConfigured] = useState(false);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function initialize() {
    setPhase('loading');
    setError('');
    try {
      const setup = await getSetupStatus();
      setSetupConfigured(setup.setupConfigured);
      if (setup.setupRequired) {
        setPhase('setup');
        return;
      }
      const result = await getCurrentUser();
      setUser(result.user);
      setPhase(result.user?.mustChangePassword ? 'password' : result.user ? 'app' : 'login');
    } catch (loadError) {
      setError(loadError.message);
      setPhase('unavailable');
    }
  }

  useEffect(() => { initialize(); }, []);

  async function submitAuth(values) {
    setSubmitting(true);
    setError('');
    try {
      const result = phase === 'setup'
        ? await setupCeo(values)
        : phase === 'password'
          ? await changePassword(values)
          : await login(values);
      setUser(result.user);
      setPhase(result.user.mustChangePassword ? 'password' : 'app');
    } catch (authError) {
      setError(authError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    await logout();
    setUser(null);
    setError('');
    setPhase('login');
  }

  if (phase === 'loading') return <AuthNotice message="Checking account access…" />;
  if (phase === 'unavailable') return <AuthNotice message={error || 'The API is unavailable.'} onRetry={initialize} />;
  if (phase === 'setup' && !setupConfigured) {
    return <AuthNotice message="CEO setup is disabled. In local development, restart the API. On a production server, configure HEMS_SETUP_KEY first." />;
  }
  if (phase === 'setup' || phase === 'login' || phase === 'password') {
    return <main className="auth-shell grid min-h-screen place-items-center bg-[var(--cream)] p-6">
      <AuthForm
        key={phase}
        mode={phase}
        error={error}
        submitting={submitting}
        onSubmit={submitAuth}
      />
    </main>;
  }
  if (!user) return <AuthNotice message="Your session ended. Please sign in again." onRetry={initialize} />;
  if (user.role === 'staff' && !visibleNavigation(user).length) {
    return <AuthNotice message="Your account has no page access yet. Ask a Manager to assign permissions, then try again." onRetry={initialize} />;
  }
  return <DashboardApp key={user.id} user={user} onSignOut={signOut} />;
}

export default App;
