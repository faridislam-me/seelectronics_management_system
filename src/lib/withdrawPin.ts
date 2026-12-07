import "server-only";

import { db } from "@/db/drizzle";
import { customers, staffs } from "@/db/schema";
import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";

/**
 * Withdrawal PIN helpers shared by the customer (referral cash-out) and staff
 * (payment request) withdrawal flows.
 *
 * Only a bcrypt hash is ever stored (same `bcrypt.hash(x, 10)` as the staff /
 * admin passwords in this app). The plaintext PIN must never be logged or
 * returned to the client — every helper here returns only booleans + Bangla
 * messages.
 */

export type WithdrawPinRole = "customer" | "staff";

/** 4–6 digits only. */
export const PIN_REGEX = /^\d{4,6}$/;
/** Wrong attempts allowed before a temporary lockout kicks in. */
export const PIN_MAX_ATTEMPTS = 5;
/** Lockout duration after PIN_MAX_ATTEMPTS consecutive failures. */
export const PIN_LOCK_MINUTES = 15;

export const PIN_MESSAGES = {
  required: "উত্তোলন সম্পন্ন করতে আপনার উইথড্র PIN দিন।",
  invalidFormat: "PIN অবশ্যই ৪ থেকে ৬ সংখ্যার হতে হবে।",
  mismatch: "দুটি PIN মিলছে না। আবার চেষ্টা করুন।",
  notSet: "আপনার উইথড্র PIN এখনো সেট করা হয়নি। প্রথমে PIN সেট করুন।",
  alreadySet: "উইথড্র PIN আগেই সেট করা আছে। PIN ভুলে গেলে অ্যাডমিনের সাথে যোগাযোগ করুন।",
  wrong: (left: number) =>
    left > 0
      ? `PIN সঠিক নয়। আরও ${left} বার চেষ্টা করতে পারবেন।`
      : `অনেকবার ভুল PIN দেওয়া হয়েছে। ${PIN_LOCK_MINUTES} মিনিট পর আবার চেষ্টা করুন।`,
  locked: (minutes: number) =>
    `অনেকবার ভুল PIN দেওয়ার কারণে উত্তোলন সাময়িকভাবে বন্ধ। ${minutes} মিনিট পর আবার চেষ্টা করুন।`,
  setOk: "উইথড্র PIN সফলভাবে সেট হয়েছে।",
  resetOk: "উইথড্র PIN মুছে ফেলা হয়েছে। ব্যবহারকারী পরের উত্তোলনে নতুন PIN সেট করতে পারবেন।",
  userNotFound: "ব্যবহারকারী পাওয়া যায়নি।",
} as const;

type PinRow = {
  withdrawPinHash: string | null;
  withdrawPinFailedAttempts: number;
  withdrawPinLockedUntil: Date | null;
};

function tableFor(role: WithdrawPinRole) {
  return role === "customer"
    ? { table: customers, idCol: customers.customerId }
    : { table: staffs, idCol: staffs.staffId };
}

export async function getPinRow(role: WithdrawPinRole, userId: string): Promise<PinRow | null> {
  const { table, idCol } = tableFor(role);
  const [row] = await db
    .select({
      withdrawPinHash: table.withdrawPinHash,
      withdrawPinFailedAttempts: table.withdrawPinFailedAttempts,
      withdrawPinLockedUntil: table.withdrawPinLockedUntil,
    })
    .from(table)
    .where(eq(idCol, userId))
    .limit(1);
  return row ?? null;
}

export function isPinFormatValid(pin: unknown): pin is string {
  return typeof pin === "string" && PIN_REGEX.test(pin);
}

export async function hashPin(pin: string) {
  return bcrypt.hash(pin, 10);
}

export type VerifyPinResult =
  | { ok: true }
  | { ok: false; code: "missing" | "format" | "not_set" | "locked" | "wrong" | "not_found"; message: string };

/**
 * Verifies `pin` against the stored hash and maintains the attempt counter /
 * lockout. Call this BEFORE any balance mutation; create nothing when !ok.
 */
export async function verifyWithdrawPin(
  role: WithdrawPinRole,
  userId: string,
  pin: unknown,
): Promise<VerifyPinResult> {
  if (pin === undefined || pin === null || pin === "") {
    return { ok: false, code: "missing", message: PIN_MESSAGES.required };
  }
  if (!isPinFormatValid(pin)) {
    return { ok: false, code: "format", message: PIN_MESSAGES.invalidFormat };
  }

  const row = await getPinRow(role, userId);
  if (!row) return { ok: false, code: "not_found", message: PIN_MESSAGES.userNotFound };
  if (!row.withdrawPinHash) return { ok: false, code: "not_set", message: PIN_MESSAGES.notSet };

  const now = Date.now();
  if (row.withdrawPinLockedUntil && row.withdrawPinLockedUntil.getTime() > now) {
    const minutes = Math.max(1, Math.ceil((row.withdrawPinLockedUntil.getTime() - now) / 60000));
    return { ok: false, code: "locked", message: PIN_MESSAGES.locked(minutes) };
  }

  const matched = await bcrypt.compare(pin, row.withdrawPinHash);
  const { table, idCol } = tableFor(role);

  if (matched) {
    if (row.withdrawPinFailedAttempts > 0 || row.withdrawPinLockedUntil) {
      await db
        .update(table)
        .set({ withdrawPinFailedAttempts: 0, withdrawPinLockedUntil: null })
        .where(eq(idCol, userId));
    }
    return { ok: true };
  }

  // Wrong PIN: bump the counter atomically; lock once the limit is reached.
  // (A lock that already expired is treated as a fresh window.)
  const startedFresh = !!row.withdrawPinLockedUntil; // expired lock => start from 0
  const attempts = (startedFresh ? 0 : row.withdrawPinFailedAttempts) + 1;
  const lock = attempts >= PIN_MAX_ATTEMPTS;
  await db
    .update(table)
    .set({
      withdrawPinFailedAttempts: lock ? 0 : attempts,
      withdrawPinLockedUntil: lock ? new Date(Date.now() + PIN_LOCK_MINUTES * 60_000) : null,
    })
    .where(eq(idCol, userId));

  return { ok: false, code: "wrong", message: PIN_MESSAGES.wrong(lock ? 0 : PIN_MAX_ATTEMPTS - attempts) };
}
