-- Migration: 20261128_add_email_verification_and_notifications
-- Add email verification challenge tracking, user email_verified flag, and persistent notifications

-- 1. Add email_verified flag to users
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verified" BOOLEAN NOT NULL DEFAULT false;

-- 2. Create email_verification_challenges table
CREATE TABLE IF NOT EXISTS "email_verification_challenges" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "token_hash" VARCHAR(64) NOT NULL,
    "attempts" INT NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_email_challenges_user" ON "email_verification_challenges"("user_id");
CREATE INDEX IF NOT EXISTS "idx_email_challenges_hash" ON "email_verification_challenges"("token_hash");
CREATE INDEX IF NOT EXISTS "idx_email_challenges_active" ON "email_verification_challenges"("user_id", "used", "expires_at");

-- 3. Create notifications table
CREATE TABLE IF NOT EXISTS "notifications" (
    "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "event_key" VARCHAR(100) NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_notifications_user_event_key" ON "notifications"("user_id", "event_key");
CREATE INDEX IF NOT EXISTS "idx_notifications_user_created" ON "notifications"("user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_notifications_user_unread" ON "notifications"("user_id", "read");
