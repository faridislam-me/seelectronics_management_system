"use server";

import { db } from "@/db/drizzle";
import { customers, staffs } from "@/db/schema";
import { verifySession } from "@/lib";
import {
  PIN_MESSAGES,
  type WithdrawPinRole,
  getPinRow,
  hashPin,
  isPinFormatValid,
} from "@/lib/withdrawPin";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

/**
 * Withdrawal PIN management.
 *
 *  - getMyWithdrawPinStatus: does the logged-in customer/staff have a PIN yet?
 *  - setMyWithdrawPin:       first-time set (refuses if one already exists)
 *  - adminResetWithdrawPin:  admin-only CLEAR so a user who forgot can set a new one
 *
 * The PIN itself is checked inside the withdrawal actions
 * (requestReferralPayment / requestPayment) via lib/withdrawPin.verifyWithdrawPin.
 * Nothing here ever returns a PIN or its hash to the client.
 */

async function currentPinUser(): Promise<{ role: WithdrawPinRole; userId: string } | null> {
  const session = await verifySession(false);
  if (!session?.userId) return null;
  if (session.role !== "customer" && session.role !== "staff") return null;
  return { role: session.role, userId: session.userId as string };
}

export const getMyWithdrawPinStatus = async (): Promise<{
  success: boolean;
  message?: string;
  hasPin?: boolean;
  lockedUntil?: string | null;
}> => {
  try {
    const me = await currentPinUser();
    if (!me) return { success: false, message: "Unauthorized" };

    const row = await getPinRow(me.role, me.userId);
    if (!row) return { success: false, message: PIN_MESSAGES.userNotFound };

    const locked =
      row.withdrawPinLockedUntil && row.withdrawPinLockedUntil.getTime() > Date.now()
        ? row.withdrawPinLockedUntil.toISOString()
        : null;

    return { success: true, hasPin: !!row.withdrawPinHash, lockedUntil: locked };
  } catch (error) {
    console.error("Error reading withdraw PIN status:", error);
    return { success: false, message: "Could not check PIN status" };
  }
};

/**
 * First-time PIN set for the logged-in customer/staff. Refuses when a PIN
 * already exists so a stolen-but-logged-in session can't silently replace it.
 */
export const setMyWithdrawPin = async (data: { pin: string; confirmPin: string }) => {
  try {
    const me = await currentPinUser();
    if (!me) return { success: false, message: "Unauthorized" };

    if (!isPinFormatValid(data?.pin)) {
      return { success: false, message: PIN_MESSAGES.invalidFormat };
    }
    if (data.pin !== data.confirmPin) {
      return { success: false, message: PIN_MESSAGES.mismatch };
    }

    const hash = await hashPin(data.pin);

    // Atomic guard: only write when no hash exists yet (WHERE hash IS NULL).
    const updated =
      me.role === "customer"
        ? await db
            .update(customers)
            .set({ withdrawPinHash: hash, withdrawPinFailedAttempts: 0, withdrawPinLockedUntil: null })
            .where(and(eq(customers.customerId, me.userId), isNull(customers.withdrawPinHash)))
            .returning({ id: customers.customerId })
        : await db
            .update(staffs)
            .set({ withdrawPinHash: hash, withdrawPinFailedAttempts: 0, withdrawPinLockedUntil: null })
            .where(and(eq(staffs.staffId, me.userId), isNull(staffs.withdrawPinHash)))
            .returning({ id: staffs.staffId });

    if (updated.length === 0) {
      const row = await getPinRow(me.role, me.userId);
      if (!row) return { success: false, message: PIN_MESSAGES.userNotFound };
      return { success: false, message: PIN_MESSAGES.alreadySet, code: "already_set" as const };
    }

    return { success: true, message: PIN_MESSAGES.setOk };
  } catch (error) {
    console.error("Error setting withdraw PIN:", error);
    return { success: false, message: "PIN সেট করা যায়নি। আবার চেষ্টা করুন।" };
  }
};

/**
 * Admin-only: CLEAR a user's withdrawal PIN (and any lockout). The admin can
 * neither see nor choose a PIN — the user sets a fresh one on their next
 * withdrawal.
 */
export const adminResetWithdrawPin = async (role: WithdrawPinRole, userId: string) => {
  try {
    const session = await verifySession(false, "admin");
    if (!session) return { success: false, message: "Unauthorized" };

    if ((role !== "customer" && role !== "staff") || !userId) {
      return { success: false, message: "Invalid request" };
    }

    const cleared =
      role === "customer"
        ? await db
            .update(customers)
            .set({ withdrawPinHash: null, withdrawPinFailedAttempts: 0, withdrawPinLockedUntil: null })
            .where(eq(customers.customerId, userId))
            .returning({ id: customers.customerId })
        : await db
            .update(staffs)
            .set({ withdrawPinHash: null, withdrawPinFailedAttempts: 0, withdrawPinLockedUntil: null })
            .where(eq(staffs.staffId, userId))
            .returning({ id: staffs.staffId });

    if (cleared.length === 0) return { success: false, message: PIN_MESSAGES.userNotFound };

    revalidatePath(role === "customer" ? "/customers" : "/staffs");
    return { success: true, message: PIN_MESSAGES.resetOk };
  } catch (error) {
    console.error("Error resetting withdraw PIN:", error);
    return { success: false, message: "PIN রিসেট করা যায়নি।" };
  }
};
