# Electrical Service Manager — Production Deployment Guide

This guide explains how to deploy **Electrical Service Manager** using **MongoDB Atlas** (database + persistent GridFS receipt storage), **Render** (Node.js + Express + TypeScript backend), **Vercel** (React + TypeScript + Vite admin website), and **Expo** (Android mobile admin app) sharing a single production database.

> **Important:** Placeholder domains like `<YOUR-BACKEND-DOMAIN>` and `<YOUR-VERCEL-DOMAIN>` must be replaced with the actual URLs generated when you create your Render and Vercel services.

---

## 1. Architecture Overview

- **Database (`MongoDB Atlas`):** Stores all 8 application collections (`users`, `customers`, `works`, `income`, `expenses`, `employees`, `attendance`, `salarypayments`) plus `expense_receipts` GridFS buckets for persistent uploaded receipts (JPG/PNG/PDF).
- **Backend (`Render Web Service`):** Serves REST APIs under `/api/v1/*` and `/api/*`, handles JWT authentication (HttpOnly cross-site cookie + Bearer token), rate-limiting, PDF/Excel report exports, and GridFS receipt uploads.
- **Website (`Vercel`):** Hosts the React + Tailwind SPA (`web/`) with `web/vercel.json` client-side routing rewrites, connecting via `VITE_API_BASE_URL`.
- **Android App (`Expo / React Native`):** Connects to the exact same Render backend API using `EXPO_PUBLIC_API_URL=https://<YOUR-BACKEND-DOMAIN>/api` and Expo `SecureStore`.

---

## 2. MongoDB Atlas Setup

1. Create a free or dedicated cluster at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. **Database Access:**
   - Create a database user with **Read and write to any database** (or scoped to `electrical_service_manager`).
   - Store the username and strong generated password safely; URL-encode special characters in the password if any.
3. **Network Access:**
   - For maximum security, restrict Network Access to your Render service's **Static Outbound IP addresses** (available on Render paid/static outbound IPs, listed under *Connect -> Outbound* in Render).
   - If using Render's Free tier (dynamic outbound IPs), configure Atlas IP allowlist accordingly or use Render outbound IPs when upgrading to production static IPs; **never share or commit `MONGODB_URI`**.
4. **Connection String:**
   - Copy the **Drivers (Node.js)** `mongodb+srv://...` connection string and append the database name:
     ```text
     mongodb+srv://<username>:<password>@<cluster-url>/electrical_service_manager?retryWrites=true&w=majority
     ```
5. **Database Backups:**
   - Enable **Atlas Cloud Backups / Snapshots** (M10+ clusters) or schedule automated exports via `mongodump`:
     ```bash
     mongodump --uri="mongodb+srv://<username>:<password>@<cluster-url>/electrical_service_manager" --archive=backup-$(date +%F).gz --gzip
     ```
   - Restore test using `mongorestore --gzip --archive=backup-YYYY-MM-DD.gz`.

---

## 3. Render Backend Deployment (`backend/`)

### Deployment Files
- [render.yaml](render.yaml) (Blueprint configuration in repository root)
- [backend/package.json](backend/package.json)

### Service Settings (Render Dashboard -> New Web Service)
- **Root Directory:** `backend`
- **Runtime:** `Node`
- **Build Command:**
  ```bash
  npm ci && npm run build
  ```
- **Start Command:**
  ```bash
  npm run start
  ```
  *(Executes `node dist/server.js`, binds to `0.0.0.0` on `process.env.PORT`, and ensures all Mongoose indexes are created on startup.)*
- **Health Check Path:**
  ```text
  /api/v1/health
  ```

### Required Render Environment Variables
Set these in **Render -> Environment** (never commit `.env` files):

| Variable | Example / Required Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables `SameSite=None; Secure` cookies & production logs |
| `PORT` | `10000` | Render provides `PORT` automatically |
| `MONGODB_URI` | `mongodb+srv://...` | Your Atlas SRV connection string (**Secret**) |
| `JWT_SECRET` | `<64-char random hex>` | Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` (**Secret**) |
| `JWT_EXPIRES_IN` | `7d` | Admin JWT lifetime |
| `COOKIE_NAME` | `esm_access_token` | Auth cookie name |
| `BCRYPT_SALT_ROUNDS` | `12` | Password hashing cost |
| `CORS_ORIGIN` | `https://<YOUR-VERCEL-DOMAIN>` | Comma-separated exact HTTPS origins of your deployed website(s), **no wildcard `*`** |
| `BUSINESS_NAME` | `VoltCare Electrical Services` | Printed on PDF receipts |
| `BUSINESS_PHONE` | `+91 ...` | Printed on PDF receipts |
| `BUSINESS_ADDRESS` | `Your workshop address` | Printed on PDF receipts |

> **Persistent Receipt Storage Note:** Uploaded expense receipts (JPG, PNG, PDF up to 5 MB) are stored in MongoDB Atlas **GridFS (`expense_receipts`)** instead of Render's ephemeral local disk, so receipts remain intact across Render redeploys and container restarts.

---

## 4. Vercel Website Deployment (`web/`)

### Deployment Settings (Vercel Dashboard -> Add New Project)
- **Root Directory:** `web`
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Configured in [web/vercel.json](web/vercel.json) so direct URLs and browser refreshes on `/dashboard`, `/customers`, `/works/:id`, etc. rewrite cleanly to `/index.html`.

### Required Vercel Environment Variable

| Variable | Example Value | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | `https://<YOUR-RENDER-BACKEND>.onrender.com` | **Must be HTTPS** and match your deployed Render backend URL |

After adding or changing `VITE_API_BASE_URL` in Vercel, **redeploy** the Vercel project so Vite injects the production API URL into the static bundle, and make sure the exact Vercel URL (`https://<YOUR-VERCEL-DOMAIN>`) is listed in Render's `CORS_ORIGIN`.

---

## 5. Expo Android App Production Connection (`mobile/`)

1. Configure `mobile/.env` (excluded from Git via `.gitignore`) or EAS Build secrets (`eas.json`) with your deployed Render HTTPS URL:
   ```env
   EXPO_PUBLIC_API_URL=https://<YOUR-RENDER-BACKEND>.onrender.com/api
   ```
   - Production builds **never** fall back to `localhost`, `10.0.2.2`, or local LAN IP addresses.
   - Tokens are encrypted on-device via **Expo SecureStore** and sent as `Authorization: Bearer <token>`.
2. Build a production Android APK / AAB with EAS:
   ```bash
   cd mobile
   npm install -g eas-cli
   eas login
   eas build --platform android --profile preview   # APK for direct install/testing
   eas build --platform android --profile production # AAB for Google Play Store
   ```
3. You can also inspect or switch the Server URL at runtime inside the Android app on the Login screen (`Server: ...`) or **More -> Settings**.

---

## 6. Local Verification Commands (Pre-Deployment)

Run all TypeScript checks and production builds before deploying:

```bash
# Typechecks
npm run backend:typecheck
npm run web:typecheck
npm run mobile:typecheck

# Production Builds
npm run backend:build
npm run web:build

# Integration Verification Suites (backend/)
npm --prefix backend run verify:db
npm --prefix backend run verify:phase2
npm --prefix backend run verify:phase3
npm --prefix backend run verify:phase4
npm --prefix backend run verify:phase5
npm --prefix backend run verify:phase6
npm --prefix backend run verify:phase7
npm --prefix backend run verify:phase8
npm --prefix backend run verify:delete
```

---

## 7. Post-Deployment Verification Checklist

After deploying MongoDB Atlas, Render, Vercel, and installing the Expo Android build:

1. **Backend Health:** Visit `https://<YOUR-RENDER-BACKEND>.onrender.com/api/v1/health` and confirm HTTP `200` with `"database": { "connected": true }`.
2. **Admin Auth:** Open the Vercel URL -> create/sign in an admin account -> refresh the page -> verify the session stays logged in.
3. **Customers & Works:** Create a customer and a repair work on Web -> open the Android app and log in -> verify the exact same customer and work appear immediately.
4. **Income & Receipt PDF:** Record a partial or full payment -> download/share the PDF receipt.
5. **Expense & Cloud Receipt:** Upload a JPG/PNG/PDF receipt -> trigger a Render manual redeploy -> download the receipt again to verify GridFS persistence.
6. **Attendance, Salary & Reports:** Mark daily attendance, generate a monthly salary record, pay salary, verify Reports overview & `.xlsx` / PDF downloads match across Web and Android.

---

## 8. Troubleshooting Common Deployment Errors

- **CORS error on Vercel (`Origin ... is not allowed by CORS`):**
  Verify `CORS_ORIGIN` on Render includes the exact `https://...vercel.app` origin (comma-separated if using custom domain + `.vercel.app`, no trailing slash needed).
- **Login succeeds on Render, but session logs out on page refresh on Vercel:**
  Ensure `NODE_ENV=production` is set on Render so cookies use `SameSite=None; Secure`, and ensure both Vercel and Render use `https://`. (The web client also uses `Authorization: Bearer` in `sessionStorage` as a fallback for browsers blocking third-party cookies.)
- **404 Not Found when refreshing `/dashboard` or `/works/...` on Vercel:**
  Confirm Vercel **Root Directory** is `web` so [web/vercel.json](web/vercel.json) rewrites apply.
- **Render slow first request (30–50 seconds):**
  Normal for Render Free tier spin-up after 15 minutes of inactivity. Upgrade to a paid Render Starter instance for always-on zero-cold-start hosting.
- **MongoDB `MongoServerSelectionError` / DNS `querySrv ECONNREFUSED`:**
  Double-check `MONGODB_URI` username/password encoding and MongoDB Atlas **Network Access** IP allowlist.
- **Expo Mobile shows `Network error` in production:**
  Verify `EXPO_PUBLIC_API_URL=https://<YOUR-RENDER-BACKEND>.onrender.com/api` was set **before** building the APK/AAB, and verify `https://<YOUR-RENDER-BACKEND>.onrender.com/api/v1/health` opens from your phone browser.
