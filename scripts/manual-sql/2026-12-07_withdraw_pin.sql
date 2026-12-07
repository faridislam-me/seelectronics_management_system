-- Withdrawal PIN (উইথড্র PIN): customers (referral cash-out) and staffs
-- (technician / electrician payment requests) must enter a PIN before any
-- withdrawal request is created. Only a bcrypt hash is stored, plus a small
-- brute-force counter / lockout.
-- Apply to each environment's DB (local + Neon production) BEFORE merging the PR,
-- e.g. `psql "$DATABASE_URL" -f scripts/manual-sql/2026-12-07_withdraw_pin.sql`.
-- Purely additive + idempotent (safe to re-run).

ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "withdrawPinHash" text;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "withdrawPinFailedAttempts" integer DEFAULT 0 NOT NULL;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "withdrawPinLockedUntil" timestamp with time zone;

ALTER TABLE "staffs" ADD COLUMN IF NOT EXISTS "withdrawPinHash" text;
ALTER TABLE "staffs" ADD COLUMN IF NOT EXISTS "withdrawPinFailedAttempts" integer DEFAULT 0 NOT NULL;
ALTER TABLE "staffs" ADD COLUMN IF NOT EXISTS "withdrawPinLockedUntil" timestamp with time zone;
