"use server";

/**
 * Admin-only, READ-ONLY balance visibility.
 *
 * Surfaces how much money each customer / staff member currently holds so the
 * owner can reconcile against the real wallet / SuccessTopup API balance.
 * Nothing here moves money — no payouts, no credits, no schema changes.
 *
 * Two balance concepts exist in this app:
 *  - Customer referral balance: the stored ledger column
 *    `customers.referralBalance` (credited on referral bonus, debited on
 *    referral payout / mobile recharge). `customers.driveBalance` is the
 *    separate prepaid drive-pack wallet (also shown, since SE holds that cash).
 *  - Staff (technician / electrician) balance: NOT stored — computed from the
 *    `payments` ledger exactly like getStaffAvailableBalance (staffActions):
 *    SUM(amount WHERE status='credited')
 *      − SUM(amount WHERE status IN (requested,pending,processing,approved,completed)
 *                     AND invoiceNumber LIKE 'REQ-%' OR 'RCH-%')
 *    clamped at 0 per staff. Owner advances/salary (`OB_…`) never subtract.
 */

import { getStaffAvailableBalance } from "@/actions/staffActions";
import { db } from "@/db/drizzle";
import { customers, payments, staffs } from "@/db/schema";
import { verifySession } from "@/lib";
import { count, eq, sql } from "drizzle-orm";

const UNAUTHORIZED = { success: false as const, message: "Unauthorized" };

const requireAdmin = async () => {
  const s = await verifySession(false, "admin");
  return s ? { userId: s.userId as string } : null;
};

export type RoleBalanceTotal = {
  /** Sum of every staff member's (non-negative) available balance in this role. */
  total: number;
  /** Total staff rows in this role (active + blocked). */
  staffCount: number;
  /** How many of them currently hold a balance > 0. */
  withBalance: number;
};

export type AdminBalanceTotals = {
  technician: RoleBalanceTotal;
  electrician: RoleBalanceTotal;
  customerReferral: {
    total: number;
    customerCount: number;
    withBalance: number;
  };
  /** Prepaid drive-pack wallet total across customers (separate from referral). */
  customerDrive: { total: number; withBalance: number };
};

const EMPTY_ROLE: RoleBalanceTotal = { total: 0, staffCount: 0, withBalance: 0 };

/**
 * Dashboard totals: technician balance, electrician balance (by role) and the
 * total customer referral balance. Single round-trip per aggregate.
 */
export const getAdminBalanceTotals = async () => {
  try {
    if (!(await requireAdmin())) return UNAUTHORIZED;

    // Per-staff credited / withdrawn sums — same filters as
    // getStaffAvailableBalance so the dashboard total equals the sum of what
    // each profile shows.
    const perStaff = db.$with("per_staff_balance").as(
      db
        .select({
          staffId: payments.staffId,
          credited:
            sql<string>`COALESCE(SUM(${payments.amount}) FILTER (WHERE ${payments.status} = 'credited'), 0)`.as(
              "credited",
            ),
          withdrawn:
            sql<string>`COALESCE(SUM(${payments.amount}) FILTER (WHERE ${payments.status} IN ('requested', 'pending', 'processing', 'approved', 'completed') AND (${payments.invoiceNumber} LIKE 'REQ-%' OR ${payments.invoiceNumber} LIKE 'RCH-%')), 0)`.as(
              "withdrawn",
            ),
        })
        .from(payments)
        .groupBy(payments.staffId),
    );

    // Staff with no ledger rows LEFT JOIN to NULL → COALESCE → balance 0.
    const staffBalanceExpr = sql`GREATEST(0, COALESCE(${perStaff.credited}, 0) - COALESCE(${perStaff.withdrawn}, 0))`;

    const [roleRows, [customerRow]] = await Promise.all([
      db
        .with(perStaff)
        .select({
          role: staffs.role,
          staffCount: count(),
          withBalance: sql<string>`COUNT(*) FILTER (WHERE ${staffBalanceExpr} > 0)`,
          total: sql<string>`COALESCE(SUM(${staffBalanceExpr}), 0)`,
        })
        .from(staffs)
        .leftJoin(perStaff, eq(perStaff.staffId, staffs.staffId))
        .groupBy(staffs.role),
      db
        .select({
          customerCount: count(),
          // Negative referral balances (legacy data anomalies) are not a
          // liability, so they are clamped to 0 in the total.
          referralTotal: sql<string>`COALESCE(SUM(GREATEST(0, COALESCE(${customers.referralBalance}, 0))), 0)`,
          referralWithBalance: sql<string>`COUNT(*) FILTER (WHERE COALESCE(${customers.referralBalance}, 0) > 0)`,
          driveTotal: sql<string>`COALESCE(SUM(GREATEST(0, COALESCE(${customers.driveBalance}, 0))), 0)`,
          driveWithBalance: sql<string>`COUNT(*) FILTER (WHERE COALESCE(${customers.driveBalance}, 0) > 0)`,
        })
        .from(customers),
    ]);

    const byRole = (role: "technician" | "electrician"): RoleBalanceTotal => {
      const r = roleRows.find((x) => x.role === role);
      if (!r) return EMPTY_ROLE;
      return {
        total: Number(r.total) || 0,
        staffCount: Number(r.staffCount) || 0,
        withBalance: Number(r.withBalance) || 0,
      };
    };

    const data: AdminBalanceTotals = {
      technician: byRole("technician"),
      electrician: byRole("electrician"),
      customerReferral: {
        total: Number(customerRow?.referralTotal) || 0,
        customerCount: Number(customerRow?.customerCount) || 0,
        withBalance: Number(customerRow?.referralWithBalance) || 0,
      },
      customerDrive: {
        total: Number(customerRow?.driveTotal) || 0,
        withBalance: Number(customerRow?.driveWithBalance) || 0,
      },
    };

    return { success: true as const, data };
  } catch (error) {
    console.error("getAdminBalanceTotals error:", error);
    return { success: false as const, message: "Could not load balance totals" };
  }
};

/**
 * One staff member's current balance for the admin profile view. Delegates to
 * getStaffAvailableBalance so the number matches what the staff app shows.
 */
export const getStaffBalanceForAdmin = async (staffId: string) => {
  try {
    if (!(await requireAdmin())) return UNAUTHORIZED;
    if (!staffId) return { success: false as const, message: "staffId required" };

    const res = await getStaffAvailableBalance(staffId);
    if (!res.success) return { success: false as const, message: "Could not load balance" };

    return {
      success: true as const,
      data: {
        balance: res.balance,
        totalEarnings: res.totalEarnings,
        withdrawn: res.pendingPayments,
      },
    };
  } catch (error) {
    console.error("getStaffBalanceForAdmin error:", error);
    return { success: false as const, message: "Could not load balance" };
  }
};

/**
 * One customer's stored wallet balances for the admin profile view.
 */
export const getCustomerBalanceForAdmin = async (customerId: string) => {
  try {
    if (!(await requireAdmin())) return UNAUTHORIZED;
    if (!customerId) return { success: false as const, message: "customerId required" };

    const [row] = await db
      .select({
        referralBalance: customers.referralBalance,
        driveBalance: customers.driveBalance,
      })
      .from(customers)
      .where(eq(customers.customerId, customerId))
      .limit(1);

    if (!row) return { success: false as const, message: "Customer not found" };

    return {
      success: true as const,
      data: {
        referralBalance: Number(row.referralBalance ?? 0) || 0,
        driveBalance: Number(row.driveBalance ?? 0) || 0,
      },
    };
  } catch (error) {
    console.error("getCustomerBalanceForAdmin error:", error);
    return { success: false as const, message: "Could not load balance" };
  }
};
