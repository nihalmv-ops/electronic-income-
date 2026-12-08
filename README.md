# Electrical Service Manager

Single-business Electrical Repair Business Management System with a shared TypeScript/Express/MongoDB backend serving an Admin Web Portal (React + TypeScript + Tailwind CSS) and an Admin Android App (React Native + Expo).

## Current Progress

- **Phase 1 (Complete):** Project initialization, TypeScript setup, MongoDB connection, 8 Mongoose collections with relationships/timestamps/financial constraints, Express server & health endpoint.
- **Phase 2 (Complete):** Admin authentication (login, HttpOnly cookie + JWT Bearer auth, protected routes, logout, forgot/reset password), Dashboard analytics API (real MongoDB aggregations), and responsive white & dark-blue React + Tailwind Admin Dashboard with charts and recent activity.
- **Phase 3 (Complete):** Customer Management Module (`POST/GET/PUT/DELETE /api/customers`, `/api/customers/:id/works`, `/api/customers/:id/payments`), auto-generated `CUST-XXXX` IDs, duplicate phone prevention, archiving without deleting history, search/location/pending-due/status filters, pagination, and full customer profile view.
- **Phase 4 (Complete):** Electrical Repair Work Management (`POST/GET/PUT/DELETE /api/works`, `/api/works/:id/status`, `/api/works/:id/employees`, `/api/works/:id/history`, `/api/employees`), auto-generated `WRK-XXXX` IDs, itemized materials & customer charge billing, status/date/working-days tracking, multi-employee assignments & working history, and comprehensive filtering.
- **Phase 5 (Complete):** Income Management System (`GET /api/income/summary`, `GET /api/income/reports`, `POST /api/income`, `/api/income/:id/receipt/pdf`, `/api/income/:id/correct`, `/api/income/:id/refund`), instalment payments, idempotency & overpayment guards, authorized audit trail, printable PDF receipts, and Black & Electric Yellow UI theme.
- **Phase 6 (Complete):** Expense Management System (`GET/POST/PUT/DELETE /api/expenses`, `/api/expenses/categories`, `/api/expenses/:id/receipt`, `/api/expenses/work/:workId`, `/api/expenses/reports`), default & custom categories, magic-byte-validated JPG/PNG/PDF receipt uploads, job-level material reconciliation, archive-instead-of-delete with audit history, and Black & Electric Yellow UI.

## Project Structure

```text
electric-software/
├── package.json                 # Root helper scripts
├── .gitignore
├── README.md
├── backend/                     # Node.js + Express + TypeScript + Mongoose API
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   └── src/
│       ├── app.ts
│       ├── server.ts
│       ├── config/              # Env validation & MongoDB connection
│       ├── controllers/         # auth, dashboard, health
│       ├── middlewares/         # auth, validation, errorHandler, notFound
│       ├── models/              # User, Customer, Work, Income, Expense, Employee, Attendance, SalaryPayment
│       ├── routes/              # /api/v1/{health,auth,dashboard}
│       ├── scripts/             # seedAdmin, verifyPhase1, verifyPhase2
│       ├── services/            # auth & dashboard aggregation services
│       ├── types/
│       ├── utils/
│       └── validations/         # Zod request schemas
└── web/                         # React + TypeScript + Tailwind CSS Admin Portal
    ├── package.json
    ├── vite.config.ts           # Proxies /api -> http://localhost:5000 in dev
    └── src/
        ├── components/          # ProtectedRoute, StatCard, DashboardCharts, RecentActivitySection
        ├── config/              # Sidebar navigation config
        ├── context/             # AuthContext
        ├── layouts/             # Responsive DashboardLayout
        ├── pages/               # LoginPage, ForgotPasswordPage, DashboardPage, ModulePlaceholderPage
        ├── services/            # Typed API client, authService, dashboardService
        ├── types/
        └── utils/
```

## Setup & Running Locally

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
npm run seed:admin
npm run dev
```

Default seeded admin credentials (configurable in `backend/.env`):
- **Email:** `admin@electricalservice.local`
- **Password:** `Admin@123456`

### 2. Frontend Setup
```bash
cd web
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Verification Scripts
```bash
# Typecheck & Build
npm run backend:typecheck
npm run backend:build
npm run web:typecheck
npm run web:build

# Integration Verification (runs against ephemeral test DBs)
npm --prefix backend run verify:db
npm --prefix backend run verify:phase2
npm --prefix backend run verify:phase3
npm --prefix backend run verify:phase4
npm --prefix backend run verify:phase5
npm --prefix backend run verify:phase6
```
