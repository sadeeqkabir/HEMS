# Hustler Enterprise Management System

## Run locally

1. Install dependencies with `npm install`.
2. Start the API with `npm run api`.
3. In another terminal, start the React app with `npm run dev`.

Do not use VS Code's Live Server / Go Live for this app; it must run through Vite to compile JSX and proxy API requests.
The Vite development server proxies `/api` requests to `http://127.0.0.1:3001`.
The API creates `server/data/db.json` on its first start and persists business records and accounts there. During local development, if no CEO account or `HEMS_SETUP_KEY` exists, the API generates a one-time setup key and prints it in the API terminal. Enter that key on the setup page with the CEO account details. The key is never stored in the database, and setup closes permanently after CEO account creation. A fresh key is generated if the API restarts before setup is completed.

For local development, simply start the API:

```powershell
npm.cmd run api
```

Keep the printed setup key private and enter it only on your own setup page. On production servers, configure a strong `HEMS_SETUP_KEY` in the server environment before starting the API; automatic key generation is disabled in production.

Accounts use HTTP-only session cookies and hashed passwords. The CEO creates Manager and Staff accounts and shares each generated temporary password with that user once. Users must change temporary passwords on first sign-in. A Staff account cannot be created until an admin records that a government ID was checked and a face/liveness check was completed, with a non-sensitive verification reference. This is a manual attestation—the application does not itself perform biometric matching. It stores the ID type, verification flags, checker, timestamp, and reference only; do not enter ID numbers or upload identity/face media. Store those with an approved verification provider.

Managers are the system's Admin role: CEO and Managers can access all pages. Staff are read-only and can only open assigned operational pages (sales/receipts, inventory, staff reports, and operations). Dashboard, expenses/financial views, product settings, and team administration are restricted to CEO/Admin. Managers can edit business records and assign Staff page-view permissions; the CEO can view records and manage accounts but cannot edit business records. Sessions are held in memory and end when the API restarts. On HTTPS deployments set `NODE_ENV=production` (which enables Secure session cookies).

The featured Kilishi product photo is embedded from the public Instagram post and requires internet access.

## Pages

The sidebar uses browser routes: `/dashboard`, `/sales`, `/expenses`, `/inventory`, `/staff`, `/operations`, `/receipts`, `/products`, and `/team`. Vite supports direct links and refreshes on these routes. Record create, edit, and delete controls are available to Managers in sales, expenses, inventory, staff reports, operations, and products; receipts are derived from sales. Inventory records require a Nigerian state/FCT and the API derives the corresponding geopolitical zone. Staff permissions are assigned by Managers from Team & Access and cannot include restricted finance or settings pages. CEO and Admin/Managers can switch between light and dark appearance in Products & Settings; the choice is saved locally in the current browser.

## API

- `GET /api/health` — API health check.
- `GET /api/auth/setup-status`, `POST /api/auth/setup`, `GET /api/auth/me`, `POST /api/auth/login`, `POST /api/auth/logout`, and `POST /api/auth/change-password` — account setup and session authentication.
- `GET /api/dashboard` — CEO/Manager dashboard metrics, weekly sales, stock, operations, and recent sales.
- `GET /api/sales?limit=50` — list up to 100 sales (requires Sales permission).
- `POST /api/sales`, `PUT /api/sales/:id`, `DELETE /api/sales/:id` — Manager-only sale management.
- `/api/expenses`, `/api/inventory`, `/api/products`, `/api/staff-reports`, and `/api/operations` support permission-gated reads and Manager-only create/update/delete.
- `/api/users` supports CEO account creation and CEO/Manager account listing. Managers can update Staff permissions; only the CEO can deactivate accounts.
