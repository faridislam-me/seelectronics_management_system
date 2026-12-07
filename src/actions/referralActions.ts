"use server";

import { db } from "@/db/drizzle";
import { customers, referralBonuses, referralPaymentRequests } from "@/db/schema";
import { verifySession } from "@/lib";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

/**
 * Fetches referral data for the logged-in customer
 */
export const getCustomerReferralData = async () => {
  try {
    const session = await verifySession(false, "customer");
    if (!session) return { success: false, message: "Unauthorized" };

    const customerId = session.userId as string;

    // These three reads are independent, so run them as one batch instead of
    // sequential neon-http round-trips. The bonuses read also pulls each
    // referred customer's invoice + products inline (via the `referred`
    // relation), which removes the extra dependent round-trip that previously
    // ran AFTER this batch (fetch bonuses -> collect ids -> fetch customers).
    const [customer, rawBonuses, requests] = await Promise.all([
      db.query.customers.findFirst({
        where: eq(customers.customerId, customerId),
        columns: {
          referralBalance: true,
          vipCardNumber: true,
          name: true,
          phone: true,
        },
      }),
      db.query.referralBonuses.findMany({
        where: eq(referralBonuses.referrerCustomerId, customerId),
        orderBy: [desc(referralBonuses.createdAt)],
        with: {
          referred: {
            columns: { invoiceNumber: true },
            with: {
              invoice: {
                columns: { invoiceNumber: true },
                with: { products: { columns: { type: true, model: true, quantity: true } } },
              },
            },
          },
        },
      }),
      db.query.referralPaymentRequests.findMany({
        where: eq(referralPaymentRequests.customerId, customerId),
        orderBy: [desc(referralPaymentRequests.createdAt)],
      }),
    ]);

    if (!customer) return { success: false, message: "Customer not found" };

    // Attach what each referred customer bought (from their invoice) so the
    // referrer can see name, products and amount. `referred` is already loaded
    // above, so this is pure in-memory shaping (no extra query).
    const bonuses = rawBonuses.map(({ referred, ...b }) => ({
      ...b,
      invoiceNumber: referred?.invoice?.invoiceNumber ?? referred?.invoiceNumber ?? null,
      products: (referred?.invoice?.products ?? []).map((p) => ({ type: p.type, model: p.model, quantity: p.quantity })),
    }));

    return {
      success: true,
      data: {
        balance: customer.referralBalance || 0,
        vipCardNumber: customer.vipCardNumber,
        name: customer.name,
        phone: customer.phone,
        bonuses,
        requests,
      },
    };
  } catch (error) {
    console.error("Error fetching referral data:", error);
    return { success: false, message: "Could not fetch referral data" };
  }
};

/**
 * Submits a referral payment request
 */

export const requestReferralPayment = async (data: {
  amount: number;
  paymentMethod: any;
  walletNumber: string;
  /** Withdrawal PIN (4–6 digits). Required — verified before any balance is reserved. */
  pin?: string;
}) => {
  try {
    const session = await verifySession(false, "customer");
    if (!session) return { success: false, message: "Unauthorized" };

    const customerId = session.userId as string;

    const customer = await db.query.customers.findFirst({
      where: eq(customers.customerId, customerId),
    });

    if (!customer) return { success: false, message: "Customer not found" };

    if (!customer.vipCardNumber || customer.vipStatus !== "approved") {
      return { success: false, message: "Only VIP members can request payouts" };
    }

    if (!(Number(data.amount) > 0)) {
      return { success: false, message: "সঠিক পরিমাণ দিন" };
    }

    if (Number(customer.referralBalance) < data.amount) {
      return { success: false, message: "Insufficient balance" };
    }

    // Withdrawal PIN gate: the app stays logged in on the phone, so anyone
    // holding it could cash out. Nothing is reserved/created unless the PIN
    // matches (lockout after repeated failures — see lib/withdrawPin).
    const { verifyWithdrawPin } = await import("@/lib/withdrawPin");
    const pinCheck = await verifyWithdrawPin("customer", customerId, data.pin);
    if (!pinCheck.ok) {
      return { success: false, message: pinCheck.message, pinError: pinCheck.code };
    }

    // Reserve (deduct) the balance now so the customer can't request more than they have.
    // Atomic guard: only succeeds if the balance is still sufficient (prevents double-spend
    // from concurrent requests — neon-http has no interactive transactions).
    const reserved = await db
      .update(customers)
      .set({ referralBalance: sql`${customers.referralBalance} - ${data.amount}` })
      .where(and(eq(customers.customerId, customerId), gte(customers.referralBalance, data.amount)))
      .returning({ customerId: customers.customerId });

    if (reserved.length === 0) {
      return { success: false, message: "Insufficient balance" };
    }

    const { generateRandomId } = await import("@/utils");
    const requestId = `RPR-${generateRandomId().slice(0, 8).toUpperCase()}`;

    try {
      await db.insert(referralPaymentRequests).values({
        requestId,
        customerId,
        vipCardNumber: customer.vipCardNumber,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        walletNumber: data.walletNumber,
        status: "requested",
        balanceReserved: true,
      });
    } catch (insertErr) {
      // Roll back the reservation if the request row could not be created.
      await db
        .update(customers)
        .set({ referralBalance: sql`${customers.referralBalance} + ${data.amount}` })
        .where(eq(customers.customerId, customerId));
      throw insertErr;
    }

    // Notify Admin
    try {
      const { notifyAdmin } = await import("./notificationActions");
      await notifyAdmin({
        type: "system",
        message: `New referral payout request of ৳${data.amount} from ${customer.name} (${customer.vipCardNumber})`,
        link: "/referral-payments",
      });
    } catch (e) {
      console.error("Failed to notify admin:", e);
    }
    import("@/lib/adminVoiceNotify").then(m => m.notifyAdminVoice("referral_withdraw")).catch(() => {});

    revalidatePath("/customer/referral");
    return {
      success: true,
      message: "Payment request submitted successfully",
      requestId
    };
  } catch (error) {
    console.error("Error requesting referral payment:", error);
    return { success: false, message: "Failed to submit request" };
  }
};

/**
 * Fetches all referral payment requests for admin
 */
export const getAllReferralPaymentRequests = async () => {
  try {
    const session = await verifySession(false, "admin");
    if (!session) return { success: false, message: "Unauthorized" };

    const data = await db.query.referralPaymentRequests.findMany({
      with: {
        customer: true,
      },
      orderBy: [desc(referralPaymentRequests.createdAt)],
    });

    return { success: true, data };
  } catch (error) {
    console.error("Error fetching referral payment requests:", error);
    return { success: false, message: "Could not fetch requests" };
  }
};

/**
 * Updates a referral payment request status (Admin)
 */
export const updateReferralPaymentStatus = async (
  id: string,
  data: {
    status: any;
    transactionId?: string;
    senderNumber?: string;
    adminNote?: string;
  }
) => {
  try {
    const session = await verifySession(false, "admin");
    if (!session) return { success: false, message: "Unauthorized" };

    const request = await db.query.referralPaymentRequests.findFirst({
      where: eq(referralPaymentRequests.id, id),
    });

    if (!request) return { success: false, message: "Request not found" };
    if (request.status !== "requested" && request.status !== "processing") {
      return { success: false, message: "Request is already processed" };
    }

    // 1. Update request status
    await db
      .update(referralPaymentRequests)
      .set({
        status: data.status,
        transactionId: data.transactionId,
        senderNumber: data.senderNumber,
        adminNote: data.adminNote,
        processedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(referralPaymentRequests.id, id));

    // 2a. On completion: for new requests the balance was already reserved (deducted) at
    //     request time, so only legacy requests (balanceReserved = false) are deducted here.
    if (data.status === "completed" && !request.balanceReserved) {
      await db
        .update(customers)
        .set({
          referralBalance: sql`${customers.referralBalance} - ${request.amount}`,
        })
        .where(eq(customers.customerId, request.customerId));
    }

    // 2b. On rejection: refund the amount that was reserved at request time.
    if (data.status === "rejected" && request.balanceReserved) {
      await db
        .update(customers)
        .set({
          referralBalance: sql`${customers.referralBalance} + ${request.amount}`,
        })
        .where(eq(customers.customerId, request.customerId));
    }

    // Notify customer when the payout is completed.
    if (data.status === "completed") {
      try {
        const { notifyCustomer } = await import("./notificationActions");
        const customer = await db.query.customers.findFirst({
          where: eq(customers.customerId, request.customerId),
        });
        if (customer) {
          await notifyCustomer({
            customerId: customer.customerId,
            phoneNumber: customer.phone,
            type: "system",
            message: `Your referral payout request for ৳${request.amount} has been completed via ${request.paymentMethod}.`,
            link: "/customer/referral",
          });
        }
      } catch (e) {
        console.error("Failed to notify customer:", e);
      }
    }

    revalidatePath("/referral-payments");
    revalidatePath("/customer/referral");
    return { success: true, message: `Request updated to ${data.status}` };
  } catch (error) {
    console.error("Error updating referral payment status:", error);
    return { success: false, message: "Failed to update request" };
  }
};

/**
 * Validates a referral VIP card number (Admin/Staff use)
 */
export const validateReferralVipCard = async (vipCardNumber: string) => {
  try {
    const referrer = await db.query.customers.findFirst({
      where: and(
        eq(customers.vipCardNumber, vipCardNumber),
        eq(customers.vipStatus, "approved")
      ),
      columns: {
        name: true,
        customerId: true,
      }
    });

    if (referrer) {
      return {
        success: true,
        message: "Valid VIP Card",
        data: { name: referrer.name }
      };
    } else {
      return { success: false, message: "Invalid or inactive VIP Card number" };
    }
  } catch (error) {
    console.error("Error validating VIP card:", error);
    return { success: false, message: "Validation failed" };
  }
};
