-- Migration: 20261122_scope_transfer_idempotency_to_user
-- Change transfers idempotency constraint from global UNIQUE(idempotency_key) to scoped UNIQUE(user_id, idempotency_key)

ALTER TABLE "transfers" DROP CONSTRAINT IF EXISTS "transfers_idempotency_key_key";

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_transfers_user_idempotency_key'
    ) THEN
        ALTER TABLE "transfers" ADD CONSTRAINT "uq_transfers_user_idempotency_key" UNIQUE ("user_id", "idempotency_key");
    END IF;
END $$;
