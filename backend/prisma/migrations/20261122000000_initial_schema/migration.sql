-- FinFlow Production Migration: 20261122_initial_schema
-- Target Database: PostgreSQL 16+

-- 1. Create Enums
CREATE TYPE "Currency" AS ENUM ('EGP', 'USD', 'EUR', 'GBP');
CREATE TYPE "KycStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REVERSED');
CREATE TYPE "TransactionType" AS ENUM ('DEPOSIT', 'WITHDRAWAL', 'EXCHANGE', 'TRANSFER', 'FEE');
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE', 'CLEARING');
CREATE TYPE "PostingDirection" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "IdempotencyStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

-- 2. Users Table
CREATE TABLE "users" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "full_name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(255) UNIQUE NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "password_salt" VARCHAR(64) NOT NULL,
    "pin_hash" VARCHAR(255) NOT NULL,
    "pin_salt" VARCHAR(64) NOT NULL,
    "kyc_status" "KycStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "kyc_document_type" VARCHAR(50),
    "kyc_document_ref" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Sessions Table
CREATE TABLE "sessions" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "token_hash" VARCHAR(64) UNIQUE NOT NULL,
    "refresh_token" VARCHAR(128) UNIQUE,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_sessions_user" ON "sessions"("user_id");

-- 4. Wallets Table
CREATE TABLE "wallets" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID UNIQUE NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Wallet Balances (Materialized Projection with Non-Negative Invariant)
CREATE TABLE "wallet_balances" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "wallet_id" UUID NOT NULL REFERENCES "wallets"("id") ON DELETE CASCADE,
    "currency" "Currency" NOT NULL,
    "amount_cents" BIGINT NOT NULL DEFAULT 0,
    "version" INT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "chk_balance_non_negative" CHECK ("amount_cents" >= 0),
    CONSTRAINT "uq_wallet_currency" UNIQUE ("wallet_id", "currency")
);
CREATE INDEX "idx_wallet_balances_wallet" ON "wallet_balances"("wallet_id");

-- 6. Chart of Accounts (Double-Entry Account Dimension)
CREATE TABLE "ledger_accounts" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "code" VARCHAR(100) UNIQUE NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "AccountType" NOT NULL,
    "currency" "Currency" NOT NULL,
    "wallet_id" UUID REFERENCES "wallets"("id") ON DELETE SET NULL,
    "allow_negative" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_ledger_accounts_type_curr" ON "ledger_accounts"("type", "currency");

-- 7. Immutable Journal Entries (Atomic Business Events)
CREATE TABLE "ledger_journal_entries" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "transaction_ref" VARCHAR(100) UNIQUE NOT NULL,
    "type" "TransactionType" NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB
);
CREATE INDEX "idx_journal_entries_type_ts" ON "ledger_journal_entries"("type", "timestamp");

-- 8. Ledger Postings (Immutable Double-Entry Debits/Credits)
CREATE TABLE "ledger_postings" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "journal_entry_id" UUID NOT NULL REFERENCES "ledger_journal_entries"("id") ON DELETE RESTRICT,
    "account_id" UUID NOT NULL REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT,
    "direction" "PostingDirection" NOT NULL,
    "amount_cents" BIGINT NOT NULL,
    "currency" "Currency" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "chk_posting_amount_positive" CHECK ("amount_cents" > 0)
);
CREATE INDEX "idx_postings_journal" ON "ledger_postings"("journal_entry_id");
CREATE INDEX "idx_postings_account_ts" ON "ledger_postings"("account_id", "created_at");

-- 9. Beneficiaries
CREATE TABLE "beneficiaries" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "name" VARCHAR(100) NOT NULL,
    "account_identifier" VARCHAR(50) NOT NULL,
    "country" VARCHAR(3) NOT NULL,
    "currency" "Currency" NOT NULL,
    "bank_name" VARCHAR(100),
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_beneficiaries_user" ON "beneficiaries"("user_id", "status");

-- 10. Exchange Quotes (With Expiry TTL)
CREATE TABLE "exchange_quotes" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "from_currency" "Currency" NOT NULL,
    "to_currency" "Currency" NOT NULL,
    "source_amount_cents" BIGINT NOT NULL,
    "exchange_rate" DECIMAL(18, 6) NOT NULL,
    "fee_cents" BIGINT NOT NULL,
    "target_amount_cents" BIGINT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_quotes_lookup" ON "exchange_quotes"("user_id", "used", "expires_at");

-- 11. Transfers
CREATE TABLE "transfers" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id"),
    "beneficiary_id" UUID NOT NULL REFERENCES "beneficiaries"("id"),
    "source_currency" "Currency" NOT NULL,
    "target_currency" "Currency" NOT NULL,
    "source_amount_cents" BIGINT NOT NULL,
    "fee_cents" BIGINT NOT NULL,
    "target_amount_cents" BIGINT NOT NULL,
    "exchange_rate" DECIMAL(18, 6) NOT NULL,
    "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
    "reference" VARCHAR(100),
    "idempotency_key" VARCHAR(64) UNIQUE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_transfers_user" ON "transfers"("user_id", "status");

-- 12. Idempotency Records (With TTL Zombie Lock Expiration)
CREATE TABLE "idempotency_records" (
    "key" VARCHAR(64) NOT NULL,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "endpoint" VARCHAR(150) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'PROCESSING',
    "status_code" INT,
    "response_body" JSONB,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("user_id", "key")
);
CREATE INDEX "idx_idempotency_status_exp" ON "idempotency_records"("status", "expires_at");

-- 13. Audit Logs (Security & Compliance Trail)
CREATE TABLE "audit_logs" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
    "action" VARCHAR(100) NOT NULL,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(255),
    "payload" JSONB,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_audit_logs_lookup" ON "audit_logs"("user_id", "action", "timestamp");
