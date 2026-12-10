# Electrical Service Manager

Single-business Electrical Repair Business Management System with a shared TypeScript/Express/MongoDB backend serving an Admin Web Portal (React + TypeScript + Tailwind CSS) and an Admin Android App (React Native + Expo + Expo Router + Expo SecureStore).

## Current Progress

- **Phase 1 (Complete):** Project initialization, TypeScript setup, MongoDB connection, 8 Mongoose collections with relationships/timestamps/financial constraints, Express server & health endpoint.
- **Phase 2 (Complete):** Admin authentication (login, single-admin signup, HttpOnly cookie + JWT Bearer auth, protected routes, logout, forgot/reset password), Dashboard analytics API (real MongoDB aggregations), and responsive Admin Dashboard with charts and recent activity.
- **Phase 3 (Complete):** Customer Management Module (`POST/GET/PUT/DELETE /api/customers`, `/api/customers/:id/works`, `/api/customers/:id/payments`, permanent delete), auto-generated `CUST-XXXX` IDs, duplicate phone prevention, archiving without deleting history, total/paid/pending balances, and full customer profile view.
- **Phase 4 (Complete):** Electrical Repair Work Management (`POST/GET/PUT/DELETE /api/works`, `/api/works/quick-complete`, `/api/works/:id/profit`, `/api/works/:id/status`, `/api/works/:id/employees`, `/api/works/:id/history`, `/api/employees`), itemized materials, employee assignments, per-work profit calculation, and quick 1-step client work entry.
- **Phase 5 (Complete):** Income Management System (`GET /api/income/summary`, `GET /api/income/reports`, `POST /api/income`, `/api/income/:id/receipt/pdf`, `/api/income/:id/correct`, `/api/income/:id/refund`), instalment payments, idempotency & overpayment guards, authorized audit trail, printable PDF receipts, and Black & Electric Yellow UI theme.
- **Phase 6 (Complete):** Expense Management System (`GET/POST/PUT/DELETE /api/expenses`, `/api/expenses/categories`, `/api/expenses/:id/receipt`, `/api/expenses/work/:workId`, `/api/expenses/reports`), default & custom categories, JPG/PNG/PDF receipt uploads, job-level material reconciliation, archive-instead-of-delete with audit history.
- **Phase 7 (Complete):** Employee Management, Attendance & Salary Payroll (`POST/GET/PUT/DELETE /api/employees`, `/api/attendance`, `/api/attendance/bulk`, `/api/salaries/calculate`, `/api/salaries/generate`, `/api/salaries/payments`, printable PDF salary vouchers, single-counted expense integration).
- **Phase 8 (Complete):** Monthly & Yearly Financial Reports (`GET /api/reports/overview`, `Asia/Kolkata` timezone presets, PDF & `.xlsx` Excel exports for income, expenses, salaries, and customer pending dues).
- **Phase 9 (Complete):** Electrical Service Manager Android App (`mobile/`) built with React Native, Expo, TypeScript, Expo Router, and Expo SecureStore in a Black & Electric Yellow theme connected directly to the shared Express + MongoDB backend.

## Project Structure

```text
electric-software/
├── package.json                 # Root helper scripts
├── .gitignore
├── README.md
├── backend/                     # Node.js + Express + TypeScript + Mongoose API
├── web/                         # React + TypeScript + Tailwind CSS Admin Portal
└── mobile/                      # React Native + Expo + Expo Router Android Admin App
    ├── app/                     # File-based routes ((auth), (tabs), detail & module screens)
    └── src/
        ├── components/          # Black & Electric Yellow UI kit & SVG charts
        ├── context/             # AuthContext (SecureStore JWT + 401 auto-logout)
        ├── services/            # Shared REST API client + typed module services
        ├── theme/               # Black & Electric Yellow theme palette
        ├── types/               # Shared API contract types
        └── utils/               # Currency/date formatters & file sharing helpers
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

### 2. Web Admin Portal
```bash
cd web
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 3. Android Mobile App (`mobile/`)
```bash
cd mobile
npm install
cp .env.example .env
npm run android
```
- **Android Emulator:** Connects to `http://10.0.2.2:5000` by default.
- **Physical Android Phone (Expo Go):** Set `EXPO_PUBLIC_API_URL=http://<YOUR_PC_LAN_IP>:5000` in `mobile/.env` OR tap **"Server: ... (Tap to change)"** right on the app's Login / Settings screen and test the connection live against `/api/v1/health`.

### 4. Verification Scripts
```bash
# Typecheck & Build
npm run backend:typecheck
npm run backend:build
npm run web:typecheck
npm run web:build
npm run mobile:typecheck
```
