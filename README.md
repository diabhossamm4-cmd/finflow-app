# FinFlow — Enterprise Digital Wallet & Money Transfer Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=flat-square&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![React Native](https://img.shields.io/badge/React_Native-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)

> A modern, production-grade financial platform inspired by **Wise** and **Revolut**. FinFlow combines an enterprise **NestJS double-entry bookkeeping ledger** with a reactive **Expo React Native mobile application**, featuring zero floating-point math, biometric authentication, offline resilience, and fail-closed security.

---

## 🌟 Key Highlights & Engineering Features

### 🏦 1. Double-Entry Bookkeeping Ledger Engine
- **Mathematical Invariant**: Adheres strictly to the fundamental accounting equation:
  $$\text{Assets} = \text{Liabilities} + \text{Equity} + (\text{Revenues} - \text{Expenses})$$
- **Zero-Sum Balanced Entries**: Every transaction produces balanced `DEBIT` and `CREDIT` postings per currency. Unbacked money creation or destruction is mathematically prohibited.
- **Customer Liability Isolation**: Customer wallets are liabilities (`LIABILITY:USER:<id>:<currency>`) with `allow_negative = false` to strictly eliminate overdrafts.
- **Zero Floating-Point Drift**: All monetary values are processed strictly as integer minor units (`BigInt` / cents) to completely eliminate IEEE-754 precision loss.

### 🔐 2. Enterprise-Grade Security
- **Argon2id Hashing**: Passwords and 6-digit transaction PINs are independently hashed using Argon2id with cryptographically random salts.
- **Rotating Refresh Tokens with Reuse Detection**: Session family invalidation (`Family Revocation`) triggers automatically if an old or compromised refresh token is reused.
- **Brute-Force Rate Limiting**: Sliding-window throttling on all authentication and transaction endpoints.
- **IDOR Protection**: Strict tenant isolation across user wallets, transfers, quotes, and beneficiaries.

### 📱 3. Production Mobile Experience (iOS & Android)
- **Fail-Closed Security Gate**: Corrupted keystores or tampered storage trigger a hard security block screen, preventing application execution.
- **Multitasking Privacy Shield**: Automatically obscures sensitive wallet balances and account details when the app is switched to the background or task switcher.
- **Mutex-Serialized Refresh Token Rotation**: Handles concurrent 401 API responses gracefully without race conditions or premature logouts.
- **Financial Recovery Coordinator**: Offline queuing and automatic single-flight retry with preserved `Idempotency-Key` upon network restoration.
- **Biometric Security**: Hardware-backed biometric authentication (Face ID / Fingerprint) via `expo-local-authentication` with PIN/password fallback.

---

## 📱 App Screenshots

| Sign In & Biometric Unlock | Multi-Currency Dashboard | Currency Exchange |
| :---: | :---: | :---: |
| <img src="screenshots/login-biometrics.png" alt="Sign In and Biometric Unlock" width="230" /> | <img src="screenshots/dashboard.png" alt="Multi-Currency Dashboard" width="230" /> | <img src="screenshots/exchange.png" alt="Currency Exchange" width="230" /> |

| Atomic Transfer Receipt | Activity & History | KYC Tier & Limits |
| :---: | :---: | :---: |
| <img src="screenshots/transfer-receipt.png" alt="Transfer Completed Receipt" width="230" /> | <img src="screenshots/history.png" alt="Activity and History" width="230" /> | <img src="screenshots/profile.png" alt="KYC Tier and Limits" width="230" /> |

### 📖 API Documentation (Swagger / OpenAPI 3.0)

| Auth & Session Endpoints | Wallet, Exchange & Transfer Endpoints | Transactions & DTO Schemas |
| :---: | :---: | :---: |
| <img src="screenshots/swagger-auth.png" alt="Swagger Auth Endpoints" width="280" /> | <img src="screenshots/swagger-endpoints.png" alt="Swagger Wallet and Transfer Endpoints" width="280" /> | <img src="screenshots/swagger-schemas.png" alt="Swagger Transactions and DTO Schemas" width="280" /> |

---

## 🏗️ System Architecture

```
                                      ┌─────────────────────────────────────────┐
                                      │        FinFlow Mobile App (Expo)        │
                                      │   React Native • NativeWind • Zustand   │
                                      └────────────────────┬────────────────────┘
                                                           │ HTTPS / REST
                                                           │ (Idempotency-Key / Bearer JWT)
                                                           ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                       NestJS API Gateway & Backend                                     │
│  ┌───────────────────────┐  ┌────────────────────────┐  ┌───────────────────────┐  ┌────────────────┐  │
│  │      Auth Module      │  │      Wallet Module     │  │    Exchange Module    │  │ Transfer Module│  │
│  │ Argon2id / JWT Rotate │  │ Atomic Balance Engine  │  │ Deterministic FX TTL  │  │  State Machine │  │
│  └───────────┬───────────┘  └───────────┬────────────┘  └───────────┬───────────┘  └───────┬────────┘  │
│              └──────────────────────────┼───────────────────────────┴──────────────────────┘           │
│                                         ▼                                                              │
│                         ┌───────────────────────────────┐                                              │
│                         │   Double-Entry Ledger Engine  │                                              │
│                         │  Zero-Sum Journal Postings    │                                              │
│                         └───────────────┬───────────────┘                                              │
└─────────────────────────────────────────┼──────────────────────────────────────────────────────────────┘
                                          ▼
                         ┌─────────────────────────────────┐
                         │   PostgreSQL 16+ (Prisma ORM)   │
                         │  Row-Level Locks • ACID Guarantees│
                         └─────────────────────────────────┘
```

---

## 📂 Repository Structure

```text
├── backend/                  # NestJS Enterprise Backend
│   ├── src/
│   │   ├── auth/             # Argon2id authentication, JWT, sessions & rate limiting
│   │   ├── wallet/           # Multi-currency wallet balance management
│   │   ├── ledger/           # Strict double-entry accounting engine & validator
│   │   ├── transfer/         # Atomic transfer state machine & PIN verification
│   │   ├── exchange/         # Deterministic FX quote calculator with 60s TTL
│   │   ├── beneficiary/      # Beneficiary address book & account masking
│   │   ├── kyc/              # Tiered KYC limit service & compliance verification
│   │   └── common/           # BigInt serializers, exception filters, structured logger
│   ├── prisma/               # Database schema & migrations
│   └── tests/                # Integration and regression test suites
│
├── mobile/                   # React Native & Expo Mobile Client
│   ├── app/                  # Expo Router file-based navigation
│   │   ├── (auth)/           # Login, registration, PIN setup
│   │   ├── (protected)/      # Protected routes wrapper
│   │   └── (tabs)/           # Dashboard, Transfer, Exchange, Beneficiaries, Profile
│   ├── src/
│   │   ├── components/       # Financial UI components (PrivacyShield, Modals, Forms)
│   │   ├── hooks/            # TanStack Query hooks for server-state synchronization
│   │   ├── services/         # API client with Mutex-Refresh, Recovery Coordinator, Biometrics
│   │   ├── stores/           # Zustand state stores (Auth, Preferences, Transfer Wizard)
│   │   └── utils/            # Zero floating-point money engine, Idempotency manager
│   └── tests/                # End-to-end user journeys & unit test suites
│
├── docs/                     # Architectural specifications & system design
└── package.json              # Monorepo scripts and commands
```

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Mobile Client** | React Native 0.88, Expo 58, Expo Router, TypeScript, NativeWind (TailwindCSS v4), Zustand, TanStack React Query v5 |
| **Backend API** | NestJS 12, Node.js (ESM), TypeScript, Express, Swagger / OpenAPI |
| **Database & ORM**| PostgreSQL 16+, Prisma ORM, Raw atomic transactions with row-level locks |
| **Security & Auth**| Argon2id, JSON Web Tokens (JWT), Rotating Refresh Tokens, Expo SecureStore, Expo LocalAuthentication |
| **Financial Engine**| Integer Minor Units (`BigInt`), Double-Entry Ledger, Idempotency Fingerprinting |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: v20.x or v22.x+
- **npm** or **pnpm**
- **PostgreSQL** instance (Local or Docker)
- **Expo Go** app on your physical device (or iOS Simulator / Android Emulator)

### 1. Clone & Install
```bash
git clone https://github.com/YOUR_USERNAME/finflow.git
cd finflow

# Install backend dependencies
cd backend && npm install

# Install mobile dependencies
cd ../mobile && npm install
```

### 2. Configure Environment Variables

**Backend environment:**

Export these settings in the shell that starts the backend and runs migrations and tests. Use a database reserved for tests when running the test suites.

```bash
export PORT=3000
export PGHOST=127.0.0.1
export PGPORT=5432
export PGUSER=your_postgresql_user
export PGDATABASE=finflow_test_db
```

Set `NODE_ENV=production` and `JWT_SECRET` in the backend process environment before starting a shared deployment.
Outside development and test, the backend requires a configured key of at least 32 characters.
Local runs without this setting generate a process-specific key, so existing access tokens become invalid when the server restarts.

**Mobile (`mobile/.env`):**
```env
EXPO_PUBLIC_API_URL="http://localhost:3000"
EXPO_PUBLIC_TIMEOUT_MS=15000
```

### 3. Initialize Database

From the repository root, create the configured local test database once and apply the checked-in PostgreSQL migrations in order.

```bash
(
  createdb "$PGDATABASE" || exit 1
  for migration in backend/prisma/migrations/*/migration.sql; do
    psql -X -v ON_ERROR_STOP=1 -f "$migration" || exit 1
  done
)
```

For an existing database, apply only migrations that are pending for that database.

### 4. Run Development Servers

**Run Backend:**
```bash
cd backend
npm run start:dev
# Swagger API docs available at: http://localhost:3000/api/docs
```

**Run Mobile App:**
```bash
cd mobile
npm start
# Press 'i' for iOS simulator, 'a' for Android emulator, or scan QR code with Expo Go
```

---

## 🧪 Testing & Verification

The project includes thorough test suites covering unit invariants, integration workflows, concurrency, and security gates:

```bash
# Run backend tests
cd backend && npm test

# Run mobile tests
cd mobile && npm test
```

---

## 📄 License
This project is open-source under the [MIT License](LICENSE).
