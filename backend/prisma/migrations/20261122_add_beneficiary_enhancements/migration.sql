-- Migration: 20261122_add_beneficiary_enhancements
-- Add beneficiary type ('INTERNAL', 'BANK') and unique constraint on (user_id, account_identifier, currency)

ALTER TABLE "beneficiaries" ADD COLUMN IF NOT EXISTS "type" VARCHAR(20) NOT NULL DEFAULT 'BANK';

-- Ensure type is either 'INTERNAL' or 'BANK'
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_beneficiaries_type'
    ) THEN
        ALTER TABLE "beneficiaries" ADD CONSTRAINT "chk_beneficiaries_type" CHECK ("type" IN ('INTERNAL', 'BANK'));
    END IF;
END $$;

-- Enforce uniqueness of account_identifier per user and currency
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_beneficiaries_user_account_currency'
    ) THEN
        ALTER TABLE "beneficiaries" ADD CONSTRAINT "uq_beneficiaries_user_account_currency" UNIQUE ("user_id", "account_identifier", "currency");
    END IF;
END $$;
